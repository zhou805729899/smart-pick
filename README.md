# 智能选号 · 生肖玄机

一个开箱即用的号码推荐 / 开奖记录查询 App。H5 单页应用 + Android WebView 壳，一套代码两种用法：

- **手机直接用**：安装 APK（`android` 目录自行构建，见下文）
- **电脑 / 手机浏览器直接开**：打开 `game/index.html` 即可，无需安装

## 功能一览

- 🎯 **智能选号**：多种玩法选号、自定义过滤、结果保存
- 📊 **开奖记录**：全年历史数据内置，联网后自动同步最新开奖（每日约 21:32 开奖后 1-2 分钟内自动更新）
- 🔄 **四条数据链路**：JSON 接口轮询 + 原生层定时拉取 + 实时推送 + 期号兜底轮询，断网时自动回退内置数据
- 🖼 **码图浏览**：支持远程图源 + 代理镜像双通道加载，断网显示状态占位图
- 📜 **历史开奖**：按期号浏览全年记录、生肖对照、年份切换

## 目录结构

```
pick-num/
├── game/                  # H5 源码（index.html + js/css/img），可直接浏览器打开
├── android/               # Android 工程（WebView 壳，加载 assets 内的 H5）
│   └── app/src/main/assets/   # game/ 的同步副本
├── test_lucky.py          # 开发用 headless Chrome 截图脚本
└── artifacts/             # 本地构建产物（不入库）
```

## 浏览器运行

无需任何依赖：

```bash
cd game
python3 -m http.server 8080
# 浏览器访问 http://localhost:8080
```

## 构建 APK

要求：JDK 17 + Android SDK（compileSdk 34）。

**1. 生成你的签名密钥**（仓库不含签名文件）：

```bash
keytool -genkeypair -v -keystore keystore/lucky.keystore \
  -alias legend -keyalg RSA -keysize 2048 -validity 10000
```

**2. 在 `android/` 下创建 `keystore.properties`**（该文件已被 .gitignore 排除，不会上传）：

```properties
storeFile=keystore/lucky.keystore
storePassword=你的密码
keyAlias=legend
keyPassword=你的密码
```

**3. 编译**：

```bash
cd android
./gradlew assembleRelease   # 或 gradle assembleRelease
# 产物：app/build/outputs/apk/release/app-release.apk
```

> 也可以不配置签名，直接 `gradle assembleDebug` 出一个调试包先玩。

## 数据同步说明

- 内置了截至最近一期的基础数据，装上即可离线使用
- 联网后会自动拉取全年开奖数据并合并，首次打开如提示"数据已同步：新增 XX 期"属正常现象
- 所有数据源地址集中在 `game/js/realtime.js`、`game/js/refsrc.js` 的顶部常量中，可自行替换

## 隐私与免责声明

- 本工具不收集、不上传任何用户数据，全部计算在本地完成
- 仅供娱乐与数据分析学习，请理性看待，量力而行
