# 《河西守令》(Hexi Magistrate)

**换电脑继续开发请先读 [接手指南](CONTINUE.md)**，再看[画风与素材索引](docs/河西守令/README.md)和[玩法决策与开发计划](docs/河西守令/开发计划.md)。当前美术基准是 E2 淡墨街巷，旧版写实沙盘独立保留。

## PC 世情版 · 1.3.0-dev.1

[下载世情版离线试玩包](https://raw.githubusercontent.com/hanzhang998-cell/hexi-magistrate/dev/simulation/docs/simulation/hexi-simulation.zip) · [玩法与存档](docs/simulation/试玩指南.md) · [验收和改动](docs/simulation/验收.md) · [开发记录](docs/simulation/执行计划.md)

解压后用电脑打开「河西守令.html」，选「世情试局 → 柳湾失银」。查证失银、拨粮平诉，或换「秋日承业」查三代家谱和庄田租账。按 J 查世情，G 开六曹。新任自动开册，旧任可先备份再自行开册。四个试局与正式任职分开保存。

本开发分支为 dev/simulation，基于 5d503f5 的县城地图，未合入并行开发的新版地图。下方 1.2 桌面预发布包保留原有功能。

## 上一版 PC 试玩 · 1.2.0-rc.1

[Windows x64](https://github.com/hanzhang998-cell/hexi-magistrate/releases/download/v1.2.0-rc.1/HexiMagistrate-Windows-x64.zip) · [Linux x64](https://github.com/hanzhang998-cell/hexi-magistrate/releases/download/v1.2.0-rc.1/HexiMagistrate-Linux-x64.zip) · [浏览器试玩包](docs/pc/hexi-pc.zip) · [试玩指南](public/reign/README.md) · [测试与改动](docs/河西守令/PC发行验收.md)

解压整个文件夹。Windows 打开 `HexiMagistrate.exe`，Linux 运行 `HexiMagistrate`。想直接用浏览器玩，可以[下载任职单文件](https://github.com/hanzhang998-cell/hexi-magistrate/releases/download/v1.2.0-rc.1/HexiMagistrate.html)或[自由营造](https://github.com/hanzhang998-cell/hexi-magistrate/releases/download/v1.2.0-rc.1/HexiCounty.html)。两个桌面包未签名。

- **首任县令**　选「河西小邑 → 寒门 → 常制 → 执印赴任」。左上点「首年指引」，先拨款修东渠，再用「下一事」等到完工分水。
- **从残村筑城**　选「百废待兴」，先勘图再赴任。按 F 查城防，L 查地契，H 查户与宅，G 管六曹。升任知州后可在「州郡朝局 → 余银支用」设留底。
- **只想造城**　打开浏览器包的 `河西守令-县城与郊野.html`。自由营造图册与任职存档分开保存。

|岁暮长街|首年指引|
|---|---|
|![岁暮长街](docs/pc/岁暮长街.png)|![首年指引](docs/pc/首年指引.png)|

## 前版记录 · PC 全程版

[下载单机试玩包](docs/domains/hexi-domains.zip) · [试玩指南](public/reign/README.md) · [全程验收](docs/河西守令/全程验收.md) · [执行计划](docs/河西守令/全项目执行计划.md) · [桌面构建和发行检查](desktop/发行检查.md)

解压打开 `河西守令.html`，选「六曹试局 → 桥头汛急」，按 **G**，到「水土灾荒」给离田的八户发粮。想亲自打仗可接手「河谷点兵」，想看升迁选「岁暮述职」。从头经营可选「百废待兴」勘图筑城，或选「河西小邑」接手现成县城。旧档先导出备份，再按 G 启用六曹。

|岁暮南门|按 G 传阅六曹簿册|
|---|---|
|![岁暮长街](docs/domains/岁暮长街.png)|![六曹会办](docs/domains/六曹会办.png)|

本节保留初版六曹试玩。新版的 Windows、Linux 实测与兼容性见[桌面复测](docs/河西守令/桌面复测.md)。

## PC 地契与民生

[下载 PC 试玩包](docs/civic/hexi-civic.zip) · [试玩指南](public/reign/README.md) · [地契民生验收](docs/河西守令/地契民生验收.md) · [全项目计划](docs/河西守令/全项目执行计划.md)

解压打开 `河西守令.html`，选「民生试局 → 西坊议地」，按 **L**。西 9 北 8 是安玉义的田，试试换地、协商和改线各要花多少钱。到就业页给织工马瑞顺找一份雇契，再让家里的马怀秋入学。想直接看出师与考试，选择「学徒出师」或「州学选才」。

|七类地权与征收预览|子弟学成与家计|
|---|---|
|![查地契](docs/civic/地籍图.png)|![州学选才](docs/civic/州学选才.png)|

## PC 住户与街坊

[下载 PC 试玩包](docs/households/hexi-households.zip) · [试玩指南](public/reign/README.md) · [住户街坊验收](docs/河西守令/住户街坊验收.md) · [开发进度](docs/河西守令/开发进度.md)

解压后用电脑浏览器打开 `河西守令.html`，选「街坊试局 → 街坊渐盛」。按 **H** 查一户人家的住址，给他们换间近工场的房子，或把合院改成楼院。民间会自己选街口开铺、建宅，县衙可在图上划出保留地。想从头经营，选「官宅初成」。接上一版旧城，可用「河湾旧城立籍」。正式新局自动立籍，旧档可导出备份后按 H 启用。

|河湾西北坊|楼院的十六户人家|
|---|---|
|![街坊渐盛](docs/households/街坊渐盛.png)|![楼院与住户](docs/households/楼院与住户.png)|

## PC 开荒筑城

[开荒筑城试玩包](docs/frontier/hexi-frontier.zip) · [试玩指南](public/reign/README.md) · [本轮验收](docs/河西守令/开荒城防验收.md) · [项目进度](docs/河西守令/开发进度.md)

解压后用 PC 浏览器打开 `河西守令.html`，选「荒村起家 · 勘图」。看中哪块地就在那里落脚。河湾可沿塘种田，胡杨林可以留树建宅，砾原能开石筑城。按 **F** 选内寨或外郭，先立木栅，再夯土、包砖。可读入「城防存档」看同一局的建设进度。

|第一年 · 上任之初|第七年 · 河湾新城|
|---|---|
|![河湾 1731 号无墙开局](docs/frontier/无墙开局.png)|![同一局第七年街坊](docs/frontier/河湾新城.png)|

## 城市建设版

[城市建设试玩包](docs/city/hexi-city.zip) · [玩法与试局](public/reign/README.md) · [本轮验收报告](docs/河西守令/城市建设验收.md) · [执行计划](docs/河西守令/全项目执行计划.md)

解压打开 `河西守令.html`。标题页选「城建试局」，可从县令、知州或经略使接手同一座河西城。打开「营造总册」看二十四式，点「职权」比较各职授权，点「扩城」核对新城界和开支。完整任职从「执印赴任」开始。若只想自由布局，打开 `河西守令-县城与郊野.html`。

![经略使都会实机](docs/city/经略使都会.png)

## 上一版 · 执印赴任

[离线整局试玩包](docs/reign/hexi-reign.zip) · [三分钟上手](public/reign/README.md) · [测试报告](docs/河西守令/整局初版验收.md) · [全项目开发计划](docs/河西守令/全项目执行计划.md)

解压打开 `河西守令.html`。也可运行 `npm start`，访问[任职模式](http://127.0.0.1:8080/county/?play)。七种任地、四种出身，自县令起家，在原有郊野与县城中修渠、营造、巡田、治市、委官、审案和应对年考。点「下一事」快进，或读取包内的三个存档体验分水、临泽截水与入京抉择。重新打包用 `npm run package:reign`。

![执印赴任实机](docs/reign/南门县务.png)

## 地图试玩 · 县城与郊野

**建筑精修版**　进入「建筑近赏」，用左右键看八处建筑。南门正脊、窗棂、瓦缝和城墙石券均可随镜头放大，东市摊棚、村舍与玩家自建商铺也已细化。按 Esc 回到原机位。

[下载离线包](docs/county/hexi-county.zip) · [操作说明与源码](public/county/) · [测试报告与后续计划](docs/河西守令/县城郊野开发.md)

解压后用桌面浏览器打开 HTML，或运行 `npm start` 后进入[县城与郊野](http://127.0.0.1:8080/county/)。先从南门长街转向县衙，点顶部地名可切换到 20 个地点。点「前往空地」试建一间民居，或选「木桥」到北河滩横拖过河。右上角书册可读入随包示例，查看城东新坊、南郊田庄和新桥。工程保存在当前浏览器。

![县城与郊野南门实机](docs/county/南门长街.png)

## 治理试玩 · 东渠春水

[下载离线试玩包](docs/demo/hexi-demo.zip) · [操作与源码](public/demo/) · [开发进度](docs/河西守令/开发进度.md) · [玩法总纲](docs/河西守令/河西守令-玩法总纲.md) · [美术与设计资料](docs/河西守令/)

解压后用桌面浏览器打开 `index.html`。点「批阅公文」，选修法，再点地图上的渠线或田牌，比较原线修复与沿路绕行的工期、钱粮和借地户数。盖印后快进至完工，点田牌回访，再决定先保农田还是让磨坊多缴税。三种修法、两条线路、两道分水令，共十二种组合。

完整仓库可直接打开 `public/demo/index.html`，或通过本地服务访问 [东渠春水](http://localhost:8080/demo/)。用 Node.js 22.12 以上版本运行 `npm test` 检查模拟和地图。本案从正月初一至二月末，独立于原有十二日玩法。完整年度、考核与升迁可从上方任职模式进入。

![东渠支渠选线](docs/demo/branch-plan.png)

[县城实机全景](docs/demo/preview.png)

## 早期原型

古风写实移轴微缩（Tilt-Shift Miniature Diorama）关城营造与边塞百官治理沙盘。

## 核心内容

1. **阳关驿微距立体沙盘（`/`）**
   - 摄影级实体微缩景观构图：长焦斜 45° 移轴浅景深、屏幕空间深邃接触暗部（SSAO）、晴昼斜阳 / 鎏金夕照 / 边城夜灯三档实景光影。
   - 精细手工三维结构：连续收分版筑夯土城墙与剥落泥灰层理、二十一楔石券顶城门洞与「陽關驛」金匾、双层重昂斗拱立体筒瓦歇山城楼、半埋风积浮沙的错落青石板古道、青石窄水渠与九板榆木小桥、靛蓝布棚茶肆与多级分叉秋色胡杨。
   - 支持 360° 自由环视、WASD 漫游平移与滚轮推近微距检视瓦垄砖缝。

2. **丝路雄关营造与十二日边塞治政沙盘（`/game.html`）**
   - **自由筑城与样板接掌**：支持「白纸开疆 · 奉旨筑城」（于绿洲车辙古道自零画路砌墙、架设木桥、立飞檐雄关）与「阳关旧制 · 样板关城」双模式。
   - **五大古代边塞治理博弈**：
     - 关防路引查验与丝路商驼排队长龙、榷税漏卮；
     - 绿洲坎儿井水脉调配与常平仓平准米价；
     - 坊市宵禁巡防与夜市灯火繁华、走水火险；
     - 叩关流民招抚安插与丁口徭役征调；
     - 县衙正堂升堂听断公案、整肃门吏与第十二日吏部钦差考成榜。

## 本地运行

需要 Node.js 22+：

```bash
npm install
npm start
```

启动后访问 `http://localhost:8080` 即可进入微距城门沙盘，点击右下角 **「执印治城沙盘 →」**（或直接访问 `/game.html`）进入营造与治政模式。
