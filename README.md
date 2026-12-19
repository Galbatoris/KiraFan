<div align="center">
  <img src="docs/assets/kira.jpg" alt="KiraFan" width="170" style="border-radius: 24px;" />
  <h1>KiraFan ✨ — Kawaii Fan Control &amp; ARGB Studio</h1>
  <p>
    <strong>Controle real de fans PWM, curvas inteligentes, 12 modelos animados de ventoinhas, ARGB integrado e 5 avatares de anime de corpo inteiro que reagem à temperatura do seu PC.</strong>
  </p>
  <p>
    <a href="https://github.com/Galbatoris/KiraFan/releases/latest">
      <img src="https://img.shields.io/badge/Download-KiraFan%20Setup%20v2.0.0-ff8cc6?style=for-the-badge&logo=windows&logoColor=161322" alt="Download Windows Installer" />
    </a>
    <img src="https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-8ce8ff?style=for-the-badge" alt="Windows 10/11 x64" />
    <img src="https://img.shields.io/badge/ARGB-OpenRGB%20Integrado-c79eff?style=for-the-badge" alt="OpenRGB Integrado" />
  </p>
</div>

---

## ✨ Principais Recursos

- **🎛️ Controle Real de Fans PWM (estilo FanControl):** baseado em `LibreHardwareMonitorLib` (C# Bridge nativo), lê temperaturas reais de CPU, GPU e placa-mãe e controla fans com curvas interativas (**Gráfico arrastável**, **Linear**, **Fixa**, **Mix CPU+GPU**, **Sync**) + histerese + restauração automática para BIOS ao fechar.
- **🌈 Estúdio ARGB Integrado na Instalação:** já inclui o motor **OpenRGB** embutido — controle direto da placa-mãe (`Addressable Header 1 & 2`, `IO Cover`, `PCB`), memórias RAM e periféricos com efeitos nativos de hardware (**Cor Sólida**, **Dual Split 2 Cores**, **Respiração 60 FPS**, **Rainbow**, **Aurora / Water** e **Reativo à Temperatura**) sem pisca-pisca!
- **🌀 12 Modelos de Fans Animados (giram no RPM real):**
  - **Aigo DarkFlash INF 32T** *(espelho infinito hexagonal + barras laterais)*
  - **Aigo DarkFlash AR12 Pro**
  - **Lian Li Uni Fan SL-INF** & **Lian Li Uni Fan TL LCD** *(com telinha LCD mostrando o RPM ao vivo!)*
  - **Corsair iCUE QX/QL**, **NZXT F120 RGB Duo**, **Thermalright TL-C12C-S**, **DeepCool FC120**, **Cooler Master MF120 Halo²**, **Rise Mode Crystal**, **Kira Sakura ARGB** e **Noctua NF-A12x25**.
- **🎭 5 Avatares de Corpo Inteiro (20 artes exclusivas — Frio, Suave, Game e Hot):**
  - 🌸 **Kira-chan** *(Pastel Gamer)*
  - 🍊 **Capy-Sensei** *(Capivara Zen)*
  - 🍓 **Yumi** *(Maid Café Kawaii)*
  - 🕷️ **Vexia** *(Durona Elegante)*
  - ⚔️ **Kageha** *(Rebelde Cyber)*
  - *(+ suporte para subir seus próprios PNGs/GIFs nas Configurações!)*
- **🎮 Game Sync Reativo (em Configurações):** reage ao **League of Legends** (API oficial `127.0.0.1:2999`), **Resident Evil** (monitor seguro de HUD/HP) e **Valorant** (100% passivo / Vanguard-safe).

---

## 🔮 Novo na v2.0 — Layout Modo Holograma Central!

<div align="center">
  <img src="docs/assets/hologram_concept.jpg" alt="KiraFan Hologram Mode v2.0" width="820" />
  <br/>
  <sub>Layout <strong>🔮 Holograma</strong> (com alternância em 1 clique para o layout <strong>Clássico</strong>): avatar projetado no centro sobre pedestal holográfico, cercado pelas fans com medidores radiais e curva de ventilação ao vivo.</sub>
</div>

---

## 📥 Como Instalar

1. Acesse a aba **[Releases](https://github.com/Galbatoris/KiraFan/releases)** e baixe o instalador **`KiraFan Setup 2.0.0.exe`**.
2. Execute o instalador (já inclui o motor de sensores PWM e o motor ARGB OpenRGB integrado — não precisa instalar mais nada!).
3. Ao abrir o **KiraFan**, aceite o pedido de Administrador do Windows para liberar o controle real de PWM da sua placa-mãe.

> **Dica ARGB:** feche softwares concorrentes de RGB (como ASRock Polychrome Sync, Armoury Crate ou Mystic Light) antes de conectar na aba **Estúdio ARGB** para evitar conflito no barramento SMBus da memória RAM.

---

## 🛠️ Rodando a partir do Código-Fonte

```powershell
npm install
powershell -ExecutionPolicy Bypass -File native-bridge\build-bridge.ps1
npm run build:web
npm start
```

Para gerar o instalador Windows `.exe`:

```powershell
npm run build:web
npx electron-builder --win nsis
```

## 📄 Créditos & Licenças
- Motor de telemetria e controle PWM: [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) (MPL-2.0)
- Motor ARGB integrado: [OpenRGB](https://openrgb.org/) (GPL-2.0)
- Inspirado no projeto [FanControl](https://github.com/Rem0o/FanControl.Releases) de Rem0o.
