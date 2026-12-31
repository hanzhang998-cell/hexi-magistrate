# 河西守令 · PC 离线版

将整个压缩包解压到可读的独立文件夹。Windows 64 位运行 HexiMagistrate.exe，Linux x64 运行 HexiMagistrate。禁止只移动启动文件。若本机限制运行未签名的测试程序，可选择单文件浏览器版。

- 开始时选「河西小邑 → 寒门 → 常制 → 执印赴任」，或点「六曹试局」。按 G 唤出六曹，指引页可逐步查看第一年的事务。F11 全屏。
- Windows 存档在 %APPDATA%\HexiMagistrate\saves。Linux 在 $XDG_CONFIG_HOME/HexiMagistrate/saves，默认位于 ~/.config/HexiMagistrate/saves。游戏右上角书册可以直接打开目录。每个存档写入前留存上一个有效版本，意外中断会优先读取完整文件。
- 同一份任职只打开一个桌面窗口。浏览器版和桌面版独立保存，换设备或版本前从右上书册导出 JSON，在新版本的标题页读入。若旧版没有六曹，按 G 选择启用。请保留旧版导出的原件。读档失败时可复制对应的 .json.bak 到其他位置，改名为带 .json 后缀的文件再读入。
- 更新时退出游戏，将新版本另解压到空目录。存档与程序分开，沿用同一用户目录。清理旧版前先验证续玩。Linux 需要带图形桌面的兼容系统和可用的 Chromium 沙箱。
- 本包没有联网更新、遥测、内购或商店连接。Electron 与 Chromium 的许可文件在本目录，Three.js 许可在游戏文件内。仅供本地测试。
