import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';


import { chineseWriting, findListening, findMicro, findReading, findSpeaking } from './src/content';
import {
  AddPhotoScreen,
  ErrorBookScreen,
  ErrorReviewScreen,
} from './src/screens/Errors';
import { HomeScreen } from './src/screens/Home';
import {
  DeepReadingScreen,
  ListeningScreen,
  MicroScreen,
  ReadingScreen,
  SpeakingScreen,
  WeeklyQuizScreen,
  WritingScreen,
} from './src/screens/Learn';
import { ChineseScreen, EnglishScreen } from './src/screens/Library';
import { MathScreen, PaperScreen } from './src/screens/Math';
import { ParentScreen } from './src/screens/Parent';
import { LearningProvider, useLearning } from './src/store';
import { colors } from './src/theme';
import type { Screen, Tab } from './src/types';
import { Page, Toast, TopBar, type IconName } from './src/ui';

const TABS: { key: Tab; label: string; icon: IconName; outline: IconName }[] = [
  { key: 'home', label: '今天', icon: 'home', outline: 'home-outline' },
  { key: 'math', label: '数学', icon: 'calculator', outline: 'calculator-outline' },
  { key: 'chinese', label: '语文', icon: 'book', outline: 'book-outline' },
  { key: 'english', label: '英语', icon: 'headset', outline: 'headset-outline' },
  { key: 'errors', label: '错题本', icon: 'albums', outline: 'albums-outline' },
  { key: 'parent', label: '家长', icon: 'people', outline: 'people-outline' },
];

function BottomTabs() {
  const { tab, setTab } = useLearning();
  return (
    <View style={styles.tabBar}>
      {TABS.map((item) => {
        const active = tab === item.key;
        return (
          <Pressable
            key={item.key}
            onPress={() => setTab(item.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [styles.tabItem, pressed && styles.pressed]}
          >
            <Ionicons
              name={active ? item.icon : item.outline}
              size={23}
              color={active ? colors.green : colors.muted}
            />
            <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function NotFoundScreen() {
  const { goBack } = useLearning();
  return (
    <Page>
      <TopBar title="找不到内容" onBack={goBack} />
      <Text style={styles.notFound}>这个内容暂时没有准备好。</Text>
    </Page>
  );
}

function ScreenView({ screen }: { screen: Screen }) {
  switch (screen.type) {
    case 'reading': {
      const reading = findReading(screen.id);
      return reading ? <ReadingScreen reading={reading} /> : <NotFoundScreen />;
    }
    case 'listening': {
      const listening = findListening(screen.id);
      return listening ? <ListeningScreen listening={listening} /> : <NotFoundScreen />;
    }
    case 'speaking': {
      const speaking = findSpeaking(screen.id);
      return speaking ? <SpeakingScreen task={speaking} /> : <NotFoundScreen />;
    }
    case 'writing':
      return screen.id === chineseWriting.id ? <WritingScreen task={chineseWriting} /> : <NotFoundScreen />;
    case 'micro': {
      const micro = findMicro(screen.id);
      return micro ? <MicroScreen task={micro} /> : <NotFoundScreen />;
    }
    case 'paper':
      return <PaperScreen code={screen.code} />;
    case 'deepReading':
      return <DeepReadingScreen />;
    case 'weeklyQuiz':
      return <WeeklyQuizScreen />;
    case 'errorReview':
      return (
        <ErrorReviewScreen
          mode={screen.mode}
          errorId={screen.mode === 'single' ? screen.errorId : undefined}
          taskKey={screen.mode === 'daily' ? screen.taskKey : undefined}
          taskMinutes={screen.mode === 'daily' ? screen.taskMinutes : undefined}
        />
      );
    case 'addPhoto':
      return <AddPhotoScreen />;
    default:
      return <NotFoundScreen />;
  }
}

function TabView({ tab }: { tab: Tab }) {
  switch (tab) {
    case 'home':
      return <HomeScreen />;
    case 'math':
      return <MathScreen />;
    case 'chinese':
      return <ChineseScreen />;
    case 'english':
      return <EnglishScreen />;
    case 'errors':
      return <ErrorBookScreen />;
    case 'parent':
      return <ParentScreen />;
    default:
      return <HomeScreen />;
  }
}

function Root() {
  const { hydrated, screen, tab, toast } = useLearning();

  if (!hydrated) {
    return (
      <View style={styles.loading}>
        <View style={styles.loadingMark}>
          <Ionicons name="school-outline" size={32} color={colors.white} />
        </View>
        <Text style={styles.loadingTitle}>小步学习</Text>
        <Text style={styles.loadingSub}>每天一小步，进步看得见</Text>
        <ActivityIndicator color={colors.green} style={{ marginTop: 22 }} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <View style={{ flex: 1 }}>{screen ? <ScreenView screen={screen} /> : <TabView tab={tab} />}</View>
      {!screen ? <BottomTabs /> : null}
      <Toast message={toast} />
    </View>
  );
}

export default function App() {
  return (
    <LearningProvider>
      <Root />
    </LearningProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  pressed: { opacity: 0.75 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 8,
    paddingBottom: 10,
    paddingHorizontal: 6,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 4 },
  tabLabel: { fontSize: 11, color: colors.muted, fontWeight: '700' },
  tabLabelActive: { color: colors.green },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  loadingMark: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingTitle: { fontSize: 28, fontWeight: '900', color: colors.ink, marginTop: 16 },
  loadingSub: { fontSize: 14, color: colors.muted, marginTop: 6 },
  notFound: { fontSize: 16, color: colors.inkSoft, marginTop: 20 },
});
