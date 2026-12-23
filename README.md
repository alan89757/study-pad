# 小步学习（Xiaobu Study）

四年级上册语文、英语、数学练习 + 错题本，React Native + Expo 实现，最终交付 Android APK。

## 第一版内容

- **数学（云端题库）**：每天从 `study-pad-server` 抽一卷（单选/判断/填空/主观），
  **整卷做完再交卷，对错由服务端判**——答案与解析只在交卷之后才下发到平板。
  做错的题自动进错题本（可离线重做、连对 2 次算掌握）；已判分的卷可以「再练一遍」，但不会再记一次成绩。
  本期数学**不进每日计划、不给积分**（见下文「已知边界」）。
- **语文 Unit 1**：观潮、繁星、现代诗二首、原创阅读《老街的早晨》
- **语文习作**：推荐一个好地方（步骤、提纲、句式、检查清单、家长点评清单）
- **语文微写作**：写一个画面、推荐理由三条
- **英语 Unit 1（湘少版 2024）**：School places / Welcome to our school / School Open Day 三组听力，跟读、小演讲、Open Day speech 三组口语
- **每日计划**：工作日 30 分钟，周末 3 个 50 分钟段；按星期自动排
- **错题本**：App 做错的客观题自动收入；旧卷错题可拍照/相册导入（系统裁剪）；每道题连续做对 2 次算掌握
- **家长看板**：今日验收、本周正确率、学习天数、徽章、奖励约定
- **数据**：本机 AsyncStorage + 文件存储为主，可选登录云端同步（后端 `study-pad-server`）；照片同步到服务器，录音不上传
- **英语发音**：Unit 1 的 36 段英语音频已内置（Microsoft TTS 生成，en-US-JennyNeural），优先播放内置音频；只有遇到没有内置音频的文本时才回退到 Android 系统 TTS

## 已知边界（第一版）

- **数学依赖云端**：题目只存在服务端，没登录云端就只能看本机缓存过的卷（14 天内）。
  孩子不需要感知登录，但家长至少要联网登录一次（家长 → 云端同步）。
- 数学**不进 `WEEK_PLANS`、不给积分、不计学习天数**：`+10` 只由打卡任务触发，
  数学卷不产生打卡任务。将来把数学排进计划时要一并改全勤判定，否则会出现「任务能做完但 +20 拿不到」。
- 多选题暂不支持：App 交卷时显式传 `mix.multi = 0`，抽不到多选。
  题库里有多选不影响（网页端照常录），只是不进卷。
- 语文、英语的题目仍全部内置在 `src/content.ts`（共 56 题），与数学不是同一套流程。
  后续会把它们改成与数学一致的「云端抽题 + 服务端判分」，届时内置题目才删除。
- App 内“遮住旧卷答案”的涂画功能还没做；目前是“拍照时用白纸遮住答案，再拍题目”。旧卷照片先用系统裁剪。
- 旧英语听力题附音频/原文的功能还没做；旧卷听力暂时不建议直接重做，先用 App 内的新听力。
- 一键备份/恢复：后端已就绪（`E:\project\study-pad-server`）。**不登录就仍是纯本机**；在「家长 → 云端同步」填服务地址与账号后，打卡、练习记录、错题与照片会同步上云，换平板登录同一账号即可恢复。同步是离线的：没网时照常做题，改动进本机队列，回网后按幂等键重放，不会重复计分。
- 第一版内容只覆盖 Unit 1；后续按 1/14 前全册、1/15–1/18 冲刺的节奏补。

## 安装到平板

1. 把 `release/xiaobu-study-0.1.0.apk` 传到 Android 平板。
2. 允许系统安装未知来源应用。
3. 安装后打开；第一次使用相机/麦克风/照片时，按提示授权即可。
4. 不需要登录即可使用；英语 Unit 1 音频已内置。若要跨设备保留数据，在「家长 → 云端同步」里填后端地址与账号。

APK 支持 Android 7+，当前包含 `arm64-v8a` 与 `x86_64` 架构。

## 截图

![首页](docs/screenshots/home.png)

![语文 Unit 1](docs/screenshots/chinese.png)

![英语 Unit 1](docs/screenshots/english.png)

![错题本](docs/screenshots/error-book.png)

## 本地运行

```bash
npm install
npx expo start
# Android 模拟器/真机调试
npx expo run:android
```

### 连着后端一起调

先在 `E:\project\study-pad-server` 跑起服务（见该仓库 README），再在本项目根目录建 `.env.local`：

```bash
# 模拟器访问本机后端
EXPO_PUBLIC_API_URL=http://10.0.2.2:3001/api
EXPO_PUBLIC_API_KEY=与服务端 .env 中的 API_KEY 相同

# 真机（同一局域网）改成
# EXPO_PUBLIC_API_URL=http://<电脑局域网IP>:3001/api
```

`EXPO_PUBLIC_API_URL` 的主机会被 `plugins/with-api-network.cjs` 自动加入明文 HTTP 白名单，
其余主机仍保持系统默认禁止。改完环境变量要重启 Expo 并重新加载应用（原生配置变化需重新 prebuild 打包）。

## 打 APK

需要 JDK 17、Android SDK（compileSdk 37），以及 Android NDK 27.1.12297006。

> **本机已知坑**：系统环境变量 `GRADLE_USER_HOME` 被设成了 `D:\gradle\.gradle`，
> 但这台机器**没有 D 盘**，直接构建会报
> `Could not create parent directory for lock file D:\gradle\...`。
> 打包前先在本会话覆盖掉它（不要改系统设置，除非你确认要永久修正）：
>
> ```powershell
> $env:GRADLE_USER_HOME = "$env:USERPROFILE\.gradle"
> $env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'   # 本机唯一可用的 JDK 17
> $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
> ```
>
> （PATH 里还有一条同样失效的 `D:\Programs\nodejs\pnpm`，是同一批历史残留。）

```bash
# 如果尚未生成 android 目录
npx expo prebuild --platform android --no-install

cd android
gradlew.bat assembleRelease
```

APK 输出：

`android/app/build/outputs/apk/release/app-release.apk`

当前工程使用 debug keystore 给 release 签名，可直接侧载安装；正式发布到应用商店前需要换自己的签名。

当前交付 APK 包含 `arm64-v8a` 和 `x86_64` 两种架构（现代 Android 平板与模拟器）；如需兼容更老的 32 位平板，重新打包时加上 `armeabi-v7a`。

第一版按星期自动排今日任务。第一次打开如果不是周一，想从 Unit 1 开头，直接点底部「语文」/「英语」，从《观潮》或 School places 听力开始即可；今日计划仍会按当天星期显示。

## 技术栈

- Expo SDK 58 / React Native 0.88 / React 19 / TypeScript
- expo-audio（内置英语音频播放、口语录音与回放）
- expo-image-picker（拍照/相册、系统裁剪）
- expo-speech（仅作为无内置音频时的 TTS 兜底）
- expo-file-system（错题照片持久化）
- @react-native-async-storage/async-storage（学习进度、错题元数据）
- @expo/vector-icons

## 重新生成英语音频

```bash
node scripts/generate-audio.mjs
```

脚本会从 `src/content.ts` 收集全部英语听力、口语和句型文本，生成 `assets/audio/<hash>.mp3` 和 `src/audioMap.ts`。
