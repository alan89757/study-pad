export const colors = {
  bg: '#F8F3E8',
  card: '#FFFFFF',
  ink: '#22322B',
  inkSoft: '#4E6058',
  muted: '#81908A',
  line: '#E8E0D2',
  green: '#2F7D5A',
  greenDark: '#235F46',
  greenSoft: '#E3F1E9',
  orange: '#D9783C',
  orangeSoft: '#FCEADB',
  blue: '#3E76B8',
  blueSoft: '#E5EFFA',
  purple: '#7562A9',
  purpleSoft: '#EEE9F8',
  red: '#C95B4A',
  redSoft: '#FBE7E2',
  yellow: '#C9942C',
  yellowSoft: '#FBF1D5',
  // 数学专用：与语文橙 / 英语蓝 / 复习紫区分开，且不用主色绿以免和「完成」态混。
  teal: '#2C7A7B',
  tealSoft: '#E0F1F1',
  white: '#FFFFFF',
  black: '#111111',
};

export type Tone = 'green' | 'orange' | 'blue' | 'purple' | 'red' | 'yellow' | 'teal' | 'neutral';

export const toneMap: Record<Tone, { bg: string; fg: string }> = {
  green: { bg: colors.greenSoft, fg: colors.green },
  orange: { bg: colors.orangeSoft, fg: colors.orange },
  blue: { bg: colors.blueSoft, fg: colors.blue },
  purple: { bg: colors.purpleSoft, fg: colors.purple },
  red: { bg: colors.redSoft, fg: colors.red },
  yellow: { bg: colors.yellowSoft, fg: colors.yellow },
  teal: { bg: colors.tealSoft, fg: colors.teal },
  neutral: { bg: '#F0ECE3', fg: colors.inkSoft },
};

export const radii = {
  sm: 12,
  md: 18,
  lg: 24,
  xl: 30,
};
