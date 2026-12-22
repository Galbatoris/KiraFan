using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using Microsoft.Win32;
using LibreHardwareMonitor.Hardware;

namespace KiraFanBridge
{
    public class UpdateVisitor : IVisitor
    {
        public void VisitComputer(IComputer computer)
        {
            computer.Traverse(this);
        }

        public void VisitHardware(IHardware hardware)
        {
            hardware.Update();
            foreach (IHardware subHardware in hardware.SubHardware)
            {
                subHardware.Accept(this);
            }
        }

        public void VisitSensor(ISensor sensor) { }
        public void VisitParameter(IParameter parameter) { }
    }

    class Program
    {
        private static readonly object LockObj = new object();
        private static readonly Dictionary<string, ISensor> ControlSensors = new Dictionary<string, ISensor>();
        private static readonly HashSet<string> ModifiedControls = new HashSet<string>();
        private static Computer _computer;
        private static volatile bool _running = true;

        static bool IsAdministrator()
        {
            try
            {
                using (WindowsIdentity identity = WindowsIdentity.GetCurrent())
                {
                    WindowsPrincipal principal = new WindowsPrincipal(identity);
                    return principal.IsInRole(WindowsBuiltInRole.Administrator);
                }
            }
            catch
            {
                return false;
            }
        }

        static string GetPawnIoVersion()
        {
            try
            {
                using (var hklm = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64))
                using (var key = hklm.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\PawnIO"))
                {
                    var ver = key != null ? key.GetValue("DisplayVersion") as string : null;
                    if (!string.IsNullOrWhiteSpace(ver)) return ver.Trim();
                }
                using (var hklm = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64))
                using (var svc = hklm.OpenSubKey(@"SYSTEM\CurrentControlSet\Services\PawnIO"))
                {
                    if (svc != null) return "installed";
                }
            }
            catch { }
            return null;
        }

        static void EnsurePawnIoDriverSelected()
        {
            try
            {
                var lhmAsm = typeof(Computer).Assembly;
                var hdType = lhmAsm.GetType("LibreHardwareMonitor.KernelDriver.HardwareDriver");
                var kindEnum = lhmAsm.GetType("LibreHardwareMonitor.KernelDriver.HardwareDriverKind");
                if (hdType != null && kindEnum != null)
                {
                    var kindProp = hdType.GetProperty("Kind", BindingFlags.Public | BindingFlags.Static);
                    if (kindProp != null && Enum.IsDefined(kindEnum, "PawnIo"))
                    {
                        kindProp.SetValue(null, Enum.Parse(kindEnum, "PawnIo"), null);
                    }
                }
            }
            catch { }
        }

        static int ExtractTrailingNumber(string text)
        {
            if (string.IsNullOrEmpty(text)) return -1;
            Match m = Regex.Match(text, @"(\d+)\s*$");
            if (m.Success)
            {
                int n;
                if (int.TryParse(m.Groups[1].Value, out n)) return n;
            }
            return -1;
        }

        static void RestoreAllControls()
        {
            lock (LockObj)
            {
                foreach (string id in ModifiedControls.ToList())
                {
                    ISensor sensor;
                    if (ControlSensors.TryGetValue(id, out sensor) && sensor.Control != null)
                    {
                        try { sensor.Control.SetDefault(); } catch { }
                    }
                }
                ModifiedControls.Clear();
            }
        }

        static string MapCategory(HardwareType hwType)
        {
            switch (hwType)
            {
                case HardwareType.Cpu: return "cpu";
                case HardwareType.GpuNvidia:
                case HardwareType.GpuAmd:
                case HardwareType.GpuIntel: return "gpu";
                case HardwareType.Motherboard:
                case HardwareType.SuperIO: return "motherboard";
                case HardwareType.Storage: return "storage";
                case HardwareType.Cooler:
                case HardwareType.EmbeddedController: return "cooler";
                default: return "other";
            }
        }

        static void CollectHardware(
            IHardware hw,
            List<Dictionary<string, object>> temps,
            List<Dictionary<string, object>> fans,
            List<Dictionary<string, object>> controls,
            List<Dictionary<string, object>> loads)
        {
            string category = MapCategory(hw.HardwareType);

            // Map fan RPM sensors on this hardware by index AND fallback by trailing name number
            var fanByIndex = new Dictionary<int, ISensor>();
            var fanByNumber = new Dictionary<int, ISensor>();
            foreach (ISensor s in hw.Sensors)
            {
                if (s.SensorType == SensorType.Fan)
                {
                    fanByIndex[s.Index] = s;
                    int num = ExtractTrailingNumber(s.Name);
                    if (num >= 0 && !fanByNumber.ContainsKey(num))
                    {
                        fanByNumber[num] = s;
                    }
                }
            }

            foreach (ISensor sensor in hw.Sensors)
            {
                string id = sensor.Identifier.ToString();

                // CRITICAL: Always expose Control sensors even when sensor.Value is null (common on Nuvoton before SetSoftware!)
                if (sensor.SensorType == SensorType.Control)
                {
                    ControlSensors[id] = sensor;
                    float curVal = (sensor.Value.HasValue && !float.IsNaN(sensor.Value.Value) && !float.IsInfinity(sensor.Value.Value))
                        ? sensor.Value.Value
                        : 0f;

                    ISensor pairedFan = null;
                    string pairedRpmId = null;
                    int pairedRpm = -1;
                    if (!fanByIndex.TryGetValue(sensor.Index, out pairedFan))
                    {
                        int ctrlNum = ExtractTrailingNumber(sensor.Name);
                        if (ctrlNum >= 0) fanByNumber.TryGetValue(ctrlNum, out pairedFan);
                    }
                    if (pairedFan != null)
                    {
                        pairedRpmId = pairedFan.Identifier.ToString();
                        pairedRpm = (pairedFan.Value.HasValue && !float.IsNaN(pairedFan.Value.Value))
                            ? (int)Math.Round(pairedFan.Value.Value)
                            : 0;
                    }

                    bool hasControl = sensor.Control != null;
                    float minSw = hasControl ? sensor.Control.MinSoftwareValue : 0f;
                    float maxSw = hasControl ? sensor.Control.MaxSoftwareValue : 100f;
                    string modeStr = hasControl ? sensor.Control.ControlMode.ToString() : "None";

                    controls.Add(new Dictionary<string, object>
                    {
                        { "id", id },
                        { "index", sensor.Index },
                        { "name", sensor.Name },
                        { "hardware", hw.Name },
                        { "category", category },
                        { "value", Math.Round(curVal, 1) },
                        { "controllable", hasControl },
                        { "minSoftwareValue", Math.Round(minSw, 1) },
                        { "maxSoftwareValue", Math.Round(maxSw, 1) },
                        { "controlMode", modeStr },
                        { "matchedRpmId", pairedRpmId },
                        { "matchedRpm", pairedRpm }
                    });
                    continue;
                }

                if (sensor.SensorType == SensorType.Fan)
                {
                    int rpmVal = (sensor.Value.HasValue && !float.IsNaN(sensor.Value.Value) && !float.IsInfinity(sensor.Value.Value))
                        ? (int)Math.Round(sensor.Value.Value)
                        : 0;
                    fans.Add(new Dictionary<string, object>
                    {
                        { "id", id },
                        { "index", sensor.Index },
                        { "name", sensor.Name },
                        { "hardware", hw.Name },
                        { "category", category },
                        { "rpm", rpmVal }
                    });
                    continue;
                }

                if (!sensor.Value.HasValue || float.IsNaN(sensor.Value.Value) || float.IsInfinity(sensor.Value.Value))
                    continue;

                float val = sensor.Value.Value;

                if (sensor.SensorType == SensorType.Temperature)
                {
                    if (val <= 1f || val >= 120f) continue;
                    if (category == "motherboard" && val < 18f) continue;

                    temps.Add(new Dictionary<string, object>
                    {
                        { "id", id },
                        { "name", sensor.Name },
                        { "hardware", hw.Name },
                        { "category", category },
                        { "value", Math.Round(val, 1) }
                    });
                }
                else if (sensor.SensorType == SensorType.Load &&
                        (sensor.Name.IndexOf("Total", StringComparison.OrdinalIgnoreCase) >= 0 ||
                         sensor.Name.IndexOf("GPU Core", StringComparison.OrdinalIgnoreCase) >= 0))
                {
                    loads.Add(new Dictionary<string, object>
                    {
                        { "id", id },
                        { "name", sensor.Name },
                        { "hardware", hw.Name },
                        { "category", category },
                        { "value", Math.Round(val, 1) }
                    });
                }
            }

            foreach (IHardware sub in hw.SubHardware)
            {
                CollectHardware(sub, temps, fans, controls, loads);
            }
        }

        static void CommandLoop()
        {
            JavaScriptSerializer serializer = new JavaScriptSerializer();
            try
            {
                string line;
                while (_running && (line = Console.ReadLine()) != null)
                {
                    line = line.Trim();
                    if (line.Length == 0) continue;

                    try
                    {
                        var cmdObj = serializer.Deserialize<Dictionary<string, object>>(line);
                        if (cmdObj == null || !cmdObj.ContainsKey("cmd")) continue;

                        string cmd = Convert.ToString(cmdObj["cmd"]);
                        if (cmd == "shutdown")
                        {
                            _running = false;
                            break;
                        }
                        else if (cmd == "reset_all")
                        {
                            RestoreAllControls();
                            Console.WriteLine("{\"type\":\"ack\",\"cmd\":\"reset_all\",\"ok\":true}");
                        }
                        else if (cmd == "set_pwm" && cmdObj.ContainsKey("id") && cmdObj.ContainsKey("value"))
                        {
                            string id = Convert.ToString(cmdObj["id"]);
                            float val = Convert.ToSingle(cmdObj["value"], CultureInfo.InvariantCulture);
                            val = Math.Max(0f, Math.Min(100f, val));

                            bool ok = false;
                            string errMsg = null;
                            float applied = val;
                            lock (LockObj)
                            {
                                ISensor sensor;
                                if (ControlSensors.TryGetValue(id, out sensor) && sensor.Control != null)
                                {
                                    try
                                    {
                                        float minV = sensor.Control.MinSoftwareValue;
                                        float maxV = sensor.Control.MaxSoftwareValue;
                                        if (maxV <= minV) { minV = 0f; maxV = 100f; }
                                        applied = Math.Max(minV, Math.Min(maxV, val));
                                        sensor.Control.SetSoftware(applied);
                                        if (sensor.Hardware != null) sensor.Hardware.Update();
                                        ModifiedControls.Add(id);
                                        ok = true;
                                    }
                                    catch (Exception ex)
                                    {
                                        errMsg = ex.Message;
                                    }
                                }
                                else
                                {
                                    errMsg = "Controle PWM indisponivel para " + id;
                                }
                            }
                            Console.WriteLine(serializer.Serialize(new Dictionary<string, object>
                            {
                                { "type", "ack" },
                                { "cmd", "set_pwm" },
                                { "id", id },
                                { "value", Math.Round(applied, 1) },
                                { "ok", ok },
                                { "error", errMsg }
                            }));
                        }
                        else if (cmd == "reset_pwm" && cmdObj.ContainsKey("id"))
                        {
                            string id = Convert.ToString(cmdObj["id"]);
                            bool ok = false;
                            lock (LockObj)
                            {
                                ISensor sensor;
                                if (ControlSensors.TryGetValue(id, out sensor) && sensor.Control != null)
                                {
                                    try
                                    {
                                        sensor.Control.SetDefault();
                                        if (sensor.Hardware != null) sensor.Hardware.Update();
                                        ModifiedControls.Remove(id);
                                        ok = true;
                                    }
                                    catch { }
                                }
                            }
                            Console.WriteLine(serializer.Serialize(new Dictionary<string, object>
                            {
                                { "type", "ack" },
                                { "cmd", "reset_pwm" },
                                { "id", id },
                                { "ok", ok }
                            }));
                        }
                    }
                    catch (Exception ex)
                    {
                        Console.Error.WriteLine("CMD_ERR: " + ex.Message);
                    }
                }
            }
            catch
            {
                _running = false;
            }
        }

        static void Main(string[] args)
        {
            AppDomain.CurrentDomain.AssemblyResolve += (sender, eventArgs) =>
            {
                string dllName = new AssemblyName(eventArgs.Name).Name + ".dll";
                string candidate = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, dllName);
                return File.Exists(candidate) ? Assembly.LoadFrom(candidate) : null;
            };
            RunBridge();
        }

        static void RunBridge()
        {
            Console.OutputEncoding = Encoding.UTF8;
            bool isAdmin = IsAdministrator();
            string pawnIoVersion = GetPawnIoVersion();
            bool pawnIoInstalled = !string.IsNullOrEmpty(pawnIoVersion);
            JavaScriptSerializer serializer = new JavaScriptSerializer();

            AppDomain.CurrentDomain.ProcessExit += (s, e) =>
            {
                RestoreAllControls();
                try { if (_computer != null) _computer.Close(); } catch { }
            };

            try
            {
                EnsurePawnIoDriverSelected();
                // IMPORTANT: IsMemoryEnabled = false so we NEVER touch RAM SMBus/SPD (prevents RGB RAM lockouts!)
                _computer = new Computer
                {
                    IsCpuEnabled = true,
                    IsGpuEnabled = true,
                    IsMotherboardEnabled = true,
                    IsControllerEnabled = true,
                    IsStorageEnabled = true,
                    IsMemoryEnabled = false
                };
                _computer.Open();
            }
            catch (Exception ex)
            {
                Console.WriteLine(serializer.Serialize(new Dictionary<string, object>
                {
                    { "type", "error" },
                    { "isAdmin", isAdmin },
                    { "pawnIoInstalled", pawnIoInstalled },
                    { "pawnIoVersion", pawnIoVersion },
                    { "message", "Falha ao abrir LibreHardwareMonitor: " + ex.Message }
                }));
                return;
            }

            Console.WriteLine(serializer.Serialize(new Dictionary<string, object>
            {
                { "type", "ready" },
                { "isAdmin", isAdmin },
                { "pawnIoInstalled", pawnIoInstalled },
                { "pawnIoVersion", pawnIoVersion }
            }));

            Thread cmdThread = new Thread(CommandLoop) { IsBackground = true };
            cmdThread.Start();

            UpdateVisitor visitor = new UpdateVisitor();

            while (_running)
            {
                try
                {
                    var temps = new List<Dictionary<string, object>>();
                    var fans = new List<Dictionary<string, object>>();
                    var controls = new List<Dictionary<string, object>>();
                    var loads = new List<Dictionary<string, object>>();

                    lock (LockObj)
                    {
                        _computer.Accept(visitor);
                        foreach (IHardware hw in _computer.Hardware)
                        {
                            CollectHardware(hw, temps, fans, controls, loads);
                        }
                    }

                    var payload = new Dictionary<string, object>
                    {
                        { "type", "telemetry" },
                        { "isAdmin", isAdmin },
                        { "pawnIoInstalled", pawnIoInstalled },
                        { "pawnIoVersion", pawnIoVersion },
                        { "timestamp", DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() },
                        { "temperatures", temps },
                        { "fans", fans },
                        { "controls", controls },
                        { "loads", loads }
                    };

                    Console.WriteLine(serializer.Serialize(payload));
                }
                catch (Exception ex)
                {
                    Console.Error.WriteLine("LOOP_ERR: " + ex.Message);
                }

                for (int i = 0; i < 9 && _running; i++)
                {
                    Thread.Sleep(100);
                }
            }

            RestoreAllControls();
            try { _computer.Close(); } catch { }
        }
    }
}
