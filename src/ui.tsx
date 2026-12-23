import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { colors, radii, toneMap, type Tone } from './theme';
import type { DaySubject, Skill } from './types';
import { skillLabel, subjectLabel } from './logic';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 20, color = colors.ink }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

export function Page({
  children,
  withTabBar = false,
  contentStyle,
}: {
  children: ReactNode;
  withTabBar?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const topInset = Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 0) : 0;
  return (
    <View style={[styles.safe, { paddingTop: topInset }]}>
      <ScrollView
        style={styles.pageScroll}
        contentContainerStyle={[
          styles.pageContent,
          { paddingBottom: withTabBar ? 26 : 40 },
          contentStyle,
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </View>
  );
}

export function TopBar({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
}) {
  return (
    <View style={styles.topBar}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="返回"
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Icon name="chevron-back" size={24} color={colors.ink} />
        </Pressable>
      ) : (
        <View style={styles.backSpacer} />
      )}
      <View style={styles.topBarText}>
        <Text style={styles.topBarTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.topBarSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.topBarRight}>{right}</View>
    </View>
  );
}

export function Card({
  children,
  style,
  tone,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: Tone;
}) {
  return (
    <View style={[styles.card, tone ? { backgroundColor: toneMap[tone].bg } : null, style]}>
      {children}
    </View>
  );
}

export function PressableCard({
  children,
  onPress,
  style,
  disabled = false,
}: {
  children: ReactNode;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, style, pressed && !disabled && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

export function SectionTitle({
  title,
  caption,
  action,
  onAction,
}: {
  title: string;
  caption?: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {caption ? <Text style={styles.sectionCaption}>{caption}</Text> : null}
      </View>
      {action && onAction ? (
        <Pressable onPress={onAction} style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}>
          <Text style={styles.linkButtonText}>{action}</Text>
          <Icon name="chevron-forward" size={16} color={colors.green} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  icon,
  disabled = false,
  style,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.primaryButton,
        compact && styles.primaryButtonCompact,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={compact ? 16 : 19} color={colors.white} /> : null}
      <Text style={[styles.primaryButtonText, compact && styles.primaryButtonTextCompact]}>{label}</Text>
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  icon,
  style,
  compact = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.secondaryButton,
        compact && styles.primaryButtonCompact,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={compact ? 16 : 19} color={colors.green} /> : null}
      <Text style={[styles.secondaryButtonText, compact && styles.primaryButtonTextCompact]}>{label}</Text>
    </Pressable>
  );
}

/** 可锁定的小筛选块（错题本的科目筛选、家长页的册次选择都用它）。 */
export function FilterChip({
  label,
  active,
  onPress,
  disabled = false,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      style={({ pressed }) => [
        styles.filterChip,
        active && styles.filterChipActive,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function GhostButton({
  label,
  onPress,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.ghostButton, pressed && styles.pressed, style]}
    >
      {icon ? <Icon name={icon} size={18} color={colors.inkSoft} /> : null}
      <Text style={styles.ghostButtonText}>{label}</Text>
    </Pressable>
  );
}

export function Pill({
  label,
  tone = 'neutral',
  icon,
}: {
  label: string;
  tone?: Tone;
  icon?: IconName;
}) {
  return (
    <View style={[styles.pill, { backgroundColor: toneMap[tone].bg }]}>
      {icon ? <Icon name={icon} size={13} color={toneMap[tone].fg} /> : null}
      <Text style={[styles.pillText, { color: toneMap[tone].fg }]}>{label}</Text>
    </View>
  );
}

export function SubjectPill({ subject }: { subject: DaySubject | 'mixed' }) {
  const tone: Tone =
    subject === 'chinese'
      ? 'orange'
      : subject === 'english'
        ? 'blue'
        : subject === 'math'
          ? 'teal'
          : subject === 'review'
            ? 'purple'
            : 'green';
  return <Pill label={subjectLabel(subject)} tone={tone} />;
}

export function SkillPill({ skill }: { skill: Skill }) {
  const tone: Tone =
    skill === 'reading'
      ? 'orange'
      : skill === 'listening'
        ? 'blue'
        : skill === 'speaking'
          ? 'green'
          : skill === 'writing'
            ? 'purple'
            : 'neutral';
  return <Pill label={skillLabel(skill)} tone={tone} />;
}

export function ProgressBar({
  value,
  tone = colors.green,
  height = 8,
}: {
  value: number;
  tone?: string;
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <View style={[styles.progressTrack, { height, borderRadius: height / 2 }]}>
      <View
        style={{
          width: `${clamped * 100}%`,
          height,
          borderRadius: height / 2,
          backgroundColor: tone,
        }}
      />
    </View>
  );
}

export function IconBubble({
  name,
  tone = 'green',
  size = 42,
}: {
  name: IconName;
  tone?: Tone;
  size?: number;
}) {
  return (
    <View
      style={[
        styles.iconBubble,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: toneMap[tone].bg },
      ]}
    >
      <Icon name={name} size={size * 0.48} color={toneMap[tone].fg} />
    </View>
  );
}

export function EmptyState({
  icon = 'leaf-outline',
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon?: IconName;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Card style={styles.emptyCard}>
      <IconBubble name={icon} tone="yellow" size={52} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDescription}>{description}</Text>
      {actionLabel && onAction ? (
        <PrimaryButton label={actionLabel} onPress={onAction} icon="add" style={{ marginTop: 16 }} />
      ) : null}
    </Card>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View pointerEvents="none" style={styles.toastWrap}>
      <View style={styles.toast}>
        <Icon name="checkmark-circle" size={18} color={colors.white} />
        <Text style={styles.toastText}>{message}</Text>
      </View>
    </View>
  );
}

export function InfoRow({
  icon,
  label,
  value,
  tone = 'green',
}: {
  icon: IconName;
  label: string;
  value: string;
  tone?: Tone;
}) {
  return (
    <View style={styles.infoRow}>
      <View style={[styles.infoIcon, { backgroundColor: toneMap[tone].bg }]}>
        <Icon name={icon} size={17} color={toneMap[tone].fg} />
      </View>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

export function BigNumber({ value, label, tone = 'green' }: { value: string; label: string; tone?: Tone }) {
  return (
    <View style={styles.bigNumber}>
      <Text style={[styles.bigNumberValue, { color: toneMap[tone].fg }]}>{value}</Text>
      <Text style={styles.bigNumberLabel}>{label}</Text>
    </View>
  );
}

export function ScoreBanner({
  correct,
  total,
  label = '正确率',
}: {
  correct: number;
  total: number;
  label?: string;
}) {
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  return (
    <Card tone="green" style={{ alignItems: 'center', paddingVertical: 22 }}>
      <Text style={styles.scoreLabel}>{label}</Text>
      <Text style={styles.scoreValue}>{percent}%</Text>
      <Text style={styles.scoreCaption}>
        答对 {correct} / {total} 题
      </Text>
    </Card>
  );
}

export function BodyText({
  children,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  return (
    <Text style={[styles.bodyText, style]} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.45 },
  safe: { flex: 1, backgroundColor: colors.bg },
  pageScroll: { flex: 1 },
  pageContent: {
    width: '100%',
    maxWidth: 1040,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 10,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  backSpacer: { width: 42 },
  topBarText: { flex: 1 },
  topBarTitle: { fontSize: 22, fontWeight: '800', color: colors.ink },
  topBarSubtitle: { fontSize: 13, color: colors.muted, marginTop: 2 },
  topBarRight: { minWidth: 42, alignItems: 'flex-end' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: '#F0E8DC',
    shadowColor: '#6A5C4A',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 24,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: colors.ink },
  sectionCaption: { fontSize: 13, color: colors.muted, marginTop: 3 },
  linkButton: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingLeft: 8 },
  linkButtonText: { color: colors.green, fontWeight: '700', fontSize: 14 },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.green,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 16,
  },
  primaryButtonCompact: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12 },
  primaryButtonText: { color: colors.white, fontSize: 16, fontWeight: '800' },
  primaryButtonTextCompact: { fontSize: 13 },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.greenSoft,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 16,
  },
  secondaryButtonText: { color: colors.green, fontSize: 15, fontWeight: '800' },
  ghostButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  ghostButtonText: { color: colors.inkSoft, fontSize: 14, fontWeight: '700' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignSelf: 'flex-start',
  },
  pillText: { fontSize: 12, fontWeight: '800' },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F2EEE6',
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  filterChipActive: { backgroundColor: colors.greenSoft, borderColor: colors.green },
  filterChipText: { fontSize: 13, fontWeight: '800', color: colors.inkSoft },
  filterChipTextActive: { color: colors.green },
  progressTrack: { backgroundColor: '#EEE7DB', overflow: 'hidden', width: '100%' },
  iconBubble: { alignItems: 'center', justifyContent: 'center' },
  emptyCard: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 22 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: 12 },
  emptyDescription: { fontSize: 14, color: colors.muted, textAlign: 'center', lineHeight: 22, marginTop: 6 },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 16 },
  toastWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 92,
    alignItems: 'center',
    zIndex: 20,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(34,50,43,0.94)',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 999,
    maxWidth: '86%',
  },
  toastText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  infoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, gap: 10 },
  infoIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  infoLabel: { flex: 1, fontSize: 14, color: colors.inkSoft },
  infoValue: { fontSize: 15, fontWeight: '800', color: colors.ink },
  bigNumber: { alignItems: 'center', flex: 1 },
  bigNumberValue: { fontSize: 26, fontWeight: '900' },
  bigNumberLabel: { fontSize: 12, color: colors.muted, marginTop: 2 },
  scoreLabel: { fontSize: 13, color: colors.inkSoft, fontWeight: '700' },
  scoreValue: { fontSize: 46, fontWeight: '900', color: colors.green, marginVertical: 2 },
  scoreCaption: { fontSize: 14, color: colors.inkSoft },
  bodyText: { fontSize: 16, lineHeight: 27, color: colors.ink },
});

export const uiStyles = styles;
