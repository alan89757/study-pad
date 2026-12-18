# 小步学习（Xiaobu Study）

四年级上册语文、英语弱项练习 + 错题本，React Native + Expo 实现，最终交付 Android APK。

## 第一版内容

- **语文 Unit 1**：观潮、繁星、现代诗二首、原创阅读《老街的早晨》
- **语文习作**：推荐一个好地方（步骤、提纲、句式、检查清单、家长点评清单）
- **语文微写作**：写一个画面、推荐理由三条
- **英语 Unit 1（湘少版 2024）**：School places / Welcome to our school / School Open Day 三组听力，跟读、小演讲、Open Day speech 三组口语
- **每日计划**：工作日 30 分钟，周末 3 个 50 分钟段；按星期自动排
- **错题本**：App 做错的客观题自动收入；旧卷错题可拍照/相册导入（系统裁剪）；每道题连续做对 2 次算掌握
- **家长看板**：今日验收、本周正确率、学习天数、徽章、奖励约定
- **数据**：AsyncStorage + 本机文件存储，照片、录音不上传
- **英语发音**：Unit 1 的 36 段英语音频已内置（Microsoft TTS 生成，en-US-JennyNeural），优先播放内置音频；只有遇到没有内置音频的文本时才回退到 Android 系统 TTS

## 已知边界（第一版）

- App 内“遮住旧卷答案”的涂画功能还没做；目前是“拍照时用白纸遮住答案，再拍题目”。旧卷照片先用系统裁剪。
- 旧英语听力题附音频/原文的功能还没做；旧卷听力暂时不建议直接重做，先用 App 内的新听力。
- 一键备份/恢复还没做；目前数据在本机。做完第一批旧卷照片后建议先不要卸载 App。
- 第一版内容只覆盖 Unit 1；后续按 1/14 前全册、1/15–1/18 冲刺的节奏补。

## 安装到平板

1. 把 `release/xiaobu-study-0.1.0.apk` 传到 Android 平板。
2. 允许系统安装未知来源应用。
3. 安装后打开；第一次使用相机/麦克风/照片时，按提示授权即可。
4. 不需要登录，英语 Unit 1 音频已内置，学习和错题数据都保存在本机。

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

## 打 APK

需要 JDK 17、Android SDK（compileSdk 37），以及 Android NDK 27.1.12297006。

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
