<div align="center">
  <img src="docs/assets/hologram_concept.jpg" alt="KiraFan Studio Preview" width="840" style="border-radius: 20px;" />

  <h1>🌀 KiraFan — Kawaii Fan Control &amp; ARGB Studio</h1>

  <p>
    <strong>Controle real de fans PWM, curvas inteligentes, 12 modelos animados de ventoinhas, iluminação ARGB integrada e 7 personagens de corpo inteiro que reagem ao vivo à temperatura do seu PC.</strong>
  </p>

  <p>
    <a href="https://github.com/Galbatoris/KiraFan/releases/latest">
      <img src="https://img.shields.io/badge/Download-KiraFan%20v0.0.3%20Alpha-ff8cc6?style=for-the-badge&logo=windows&logoColor=161322" alt="Download Windows Installer" />
    </a>
    <a href="https://galbatoris.github.io/KiraFan/">
      <img src="https://img.shields.io/badge/Site%20Oficial-GitHub%20Pages-8ce8ff?style=for-the-badge" alt="Site Oficial" />
    </a>
    <img src="https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-c79eff?style=for-the-badge" alt="Windows 10/11 x64" />
    <img src="https://img.shields.io/badge/Driver-PawnIO%20WHQL-8ef5cb?style=for-the-badge" alt="PawnIO WHQL" />
    <img src="https://img.shields.io/badge/ARGB-OpenRGB%20Integrado-8ce8ff?style=for-the-badge" alt="OpenRGB Integrado" />
    <img src="https://img.shields.io/badge/License-MIT-ffffff?style=for-the-badge" alt="MIT License" />
  </p>

  > ⚠️ **Versão Alpha (`v0.0.3`):** projeto em desenvolvimento ativo! Detecta automaticamente **o hardware real do seu próprio PC** via **LibreHardwareMonitor 0.9.6 + PawnIO** (compatível com Windows Defender e Riot Vanguard) — nada de perfis fixos de teste.
</div>

---

## ✨ O que o KiraFan faz

| Recurso | Descrição |
| --- | --- |
| 🎛️ **Controle Real de Fans PWM (PawnIO)** | Detecta automaticamente os sensores e conectores PWM do seu PC via `LibreHardwareMonitorLib 0.9.6` + **PawnIO** (driver assinado WHQL aceito pelo Windows Defender e Riot Vanguard). Inclui curvas **Gráfico interativo**, **Linear**, **Fixa**, **Mix (CPU + GPU)**, **Sync**, **Histerese** e restauração automática para BIOS ao fechar. |
| 🌈 **Motor ARGB Integrado** | Já inclui o **OpenRGB** embutido na instalação! Controle placa-mãe, fans ARGB, memórias RAM e periféricos com efeitos nativos de hardware (**Cor Sólida**, **Dual Split**, **Respiração 60 FPS**, **Rainbow**, **Aurora/Water** e **Reativo à Temperatura** com 4 faixas vívidas e fila anti-colisão). |
| 🚀 **Iniciar com o Windows** | Ative em 1 clique em **Config → Sistema & Sobre** para iniciar automaticamente com permissão de Administrador (via Agendador de Tarefas, sem UAC) e opção de abrir **minimizado na bandeja**. |
| 🌀 **12 Modelos de Fans Animados** | As ventoinhas na tela giram na velocidade real (RPM) e brilham com a sua cor ARGB: **Aigo DarkFlash INF 32T**, **AR12 Pro**, **Lian Li Uni Fan SL-INF**, **Lian Li TL LCD** *(com RPM ao vivo no centro!)*, **Corsair QX/QL**, **NZXT F120 Duo**, **Thermalright TL-C12C-S**, **DeepCool FC120**, **Cooler Master Halo²**, **Rise Mode Crystal**, **Sakura ARGB** e **Noctua NF-A12x25**. |
| 🔮 **2 Layouts Visuais + Cenário Dinâmico** | Alterne em 1 clique entre **Minhas Fans (Cenário Vivo)** — quarto gamer anime que muda com a temperatura — e **Holograma** — avatar projetado sobre um pedestal 3D holográfico com medidores radiais e curva ao vivo! |
| 🎮 **Game Sync Reativo** | LEDs que reagem a dano, HP baixo, morte e abates no **League of Legends** (API oficial `127.0.0.1:2999`), **Resident Evil** (monitor passivo de HUD) e **Valorant** (100% passivo / Vanguard-safe). |

---

## 🎭 7 Personagens Exclusivos (28 Artes de Corpo Inteiro)

Cada avatar muda de expressão, pose, falas e cenário conforme a temperatura do seu PC (**❄️ Frio `<45°C`** · **🌸 Suave `45–64°C`** · **🎮 Game `64–78°C`** · **🔥 Hot `>78°C`**) — e você também pode subir seus próprios **PNGs ou GIFs** (com remoção automática de fundo preto!) em **Configurações → Personagens**:

<table>
  <tr>
    <td align="center"><img src="docs/assets/kira.jpg" width="135" /><br/><b>🌸 Kira-chan</b><br/><sub>Pastel Gamer</sub></td>
    <td align="center"><img src="docs/assets/capy.jpg" width="135" /><br/><b>🍊 Capy-Sensei</b><br/><sub>Capivara Zen</sub></td>
    <td align="center"><img src="docs/assets/yumi.jpg" width="135" /><br/><b>🍓 Yumi</b><br/><sub>Maid Café</sub></td>
    <td align="center"><img src="docs/assets/vexia.jpg" width="135" /><br/><b>🕷️ Vexia</b><br/><sub>Durona Elegante</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/kageha.jpg" width="135" /><br/><b>⚔️ Kageha</b><br/><sub>Rebelde Cyber</sub></td>
    <td align="center"><img src="docs/assets/ren.jpg" width="135" /><br/><b>❄️ Ren</b><br/><sub>Cool Tech Husbando</sub></td>
    <td align="center"><img src="docs/assets/kuro.jpg" width="135" /><br/><b>🔥 Kuro</b><br/><sub>Cyber Street Husbando</sub></td>
    <td align="center"><b>✨ Seu Avatar</b><br/><sub>Upload PNG / GIF<br/>nas Configurações</sub></td>
  </tr>
</table>

---

## 🏠 Cenários Reativos à Temperatura

<table>
  <tr>
    <td align="center"><img src="docs/assets/bg_cold.jpg" width="380" /><br/><sub>❄️ Frio (&lt;45°C)</sub></td>
    <td align="center"><img src="docs/assets/bg_normal.jpg" width="380" /><br/><sub>🌸 Suave (45–64°C)</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/bg_gaming.jpg" width="380" /><br/><sub>🎮 Modo Gamer (64–78°C)</sub></td>
    <td align="center"><img src="docs/assets/bg_hot.jpg" width="380" /><br/><sub>🔥 Overdrive (&gt;78°C)</sub></td>
  </tr>
</table>

---

## 📥 Como Instalar (Windows 10 / 11 x64)

1. Acesse **[Releases](https://github.com/Galbatoris/KiraFan/releases/latest)** e baixe **`KiraFan Setup 0.0.3.exe`**.
2. Execute o instalador — ele já vem **tudo em um**: **motor de sensores/PWM (`LibreHardwareMonitor 0.9.6`)**, **driver assinado [`PawnIO`](https://pawnio.eu/)** *(instalado automaticamente se o PC ainda não tiver, aceito pelo Windows Defender e Riot Vanguard)* e **motor ARGB (`OpenRGB`)** integrados!
3. Na primeira abertura, o KiraFan lê **automaticamente as peças e fans reais do seu PC**.

> **💡 Dica importante sobre ARGB:** antes de conectar na aba **ARGB**, feche softwares concorrentes de iluminação da placa-mãe (ASRock Polychrome Sync, ASUS Armoury Crate, MSI Mystic Light, Gigabyte GCC) para evitar conflito no barramento SMBus da memória RAM.

---

## ❓ Perguntas Frequentes (FAQ)

### 🔌 Minhas fans são ligadas via **SATA / Molex**, o KiraFan consegue controlar?
Depende de como elas estão conectadas ao seu PC:

| Como suas fans estão ligadas | Controla Velocidade (RPM)? | Controla Cor (ARGB)? |
| --- | :---: | :---: |
| **Direto na placa-mãe (`CPU_FAN` / `CHA_FAN` + `ADDR_LED`)** | ✅ Sim | ✅ Sim |
| **Controladora/Hub SATA + cabo PWM 4 pinos na placa-mãe** | ✅ Sim *(o SATA só alimenta e a placa-mãe controla o giro)* | ✅ Sim *(se tiver cabo 3 pinos 5V ARGB em modo MB Sync)* |
| **Controladora SATA + cabo USB 2.0 interno** *(Corsair, NZXT, Lian Li, Razer)* | ✅ Sim *(quando suportada pelo LibreHardwareMonitor)* | ✅ Sim *(via OpenRGB)* |
| **Direto no cabo SATA/Molex da fonte (ou hub só com controle remoto, sem cabo na placa-mãe)** | ❌ Não *(limitação física)* | ❌ Não |

**Por quê?** Cabos SATA/Molex ligados direto na fonte entregam apenas energia fixa (`12V`/`5V`) sem nenhum fio de dados conectado à placa-mãe — por isso nenhum software do Windows (nem a BIOS) consegue ler o RPM ou alterar a velocidade.
- **Como resolver gastando pouco:** se suas fans tiverem conector de 3/4 pinos, basta usar um **splitter ou hub PWM com cabo para a placa-mãe (`CHA_FAN`)**.

### 🛡️ Por que o KiraFan pede permissão de Administrador?
O Windows bloqueia acesso direto aos sensores de temperatura da CPU e ao chip SuperIO da placa-mãe (que controla os conectores PWM) para aplicativos comuns. Sem permissão de Administrador, normalmente apenas a placa de vídeo (GPU) fica visível.

### 💡 Os LEDs da minha memória RAM sumiram no software da placa-mãe!
Isso acontece quando dois programas de RGB (ex: OpenRGB e Polychrome Sync / Armoury Crate) acessam o barramento SMBus da RAM ao mesmo tempo. **Como resolver:** feche ambos os programas, **desligue o PC completamente**, desligue a chave da fonte por **10 segundos** e ligue novamente — e use apenas um software de RGB por vez.

---

## 🗺️ Roadmap (Próximas Versões)

- [x] Controle real de fans PWM + curvas estilo FanControl (`v0.0.1`)
- [x] 5 personagens de corpo inteiro + 12 modelos de fans animados + Holograma 3D + OpenRGB integrado (`v0.0.2`)
- [x] Migração para driver assinado **PawnIO** (LibreHardwareMonitor 0.9.6 — compatível com Defender e Vanguard) (`v0.0.3`)
- [x] 2 novos avatares estilo husbando (**Ren** & **Kuro**) + recortes transparentes refinados (`v0.0.3`)
- [x] Auto-iniciar com o Windows (como Admin + minimizado na bandeja) (`v0.0.3`)
- [x] Modo ARGB Reativo à Temperatura renovado + fila anti-colisão e reforço por zona na placa-mãe (`v0.0.3`)
- [ ] Vozes reativas de estúdio para todos os personagens (`v0.0.4`)
- [ ] Mais presets prontos no Game Sync e perfis por executável de jogo
- [ ] Suporte nativo a mais controladoras USB (Lian Li L-Connect / NZXT / Corsair)

---

## 🛠️ Compilando a partir do Código-Fonte

```powershell
git clone https://github.com/Galbatoris/KiraFan.git
cd KiraFan
npm install
npm run build:web
npm start
```

Para gerar o instalador `.exe`:
```powershell
npm run build:web
npx electron-builder --win nsis
```

## 📄 Créditos & Licenças
- **KiraFan** — licença [MIT](LICENSE)
- Telemetria e controle PWM: [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) (MPL-2.0)
- Driver de hardware assinado integrado: [PawnIO](https://pawnio.eu/) por [namazso](https://github.com/namazso/PawnIO) (GPL-2.0)
- Motor ARGB integrado: [OpenRGB](https://openrgb.org/) (GPL-2.0)
- Inspirado no incrível [FanControl](https://github.com/Rem0o/FanControl.Releases) de Rem0o.
