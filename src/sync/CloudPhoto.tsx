import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';

import { api, isLoggedIn } from '../api/client';
import { colors } from '../theme';

/**
 * 错题照片渲染。
 *
 * 本机有文件时直接用本地路径（离线可看、不耗流量）；
 * 换设备恢复后本地没有文件，就向后端换一条带签名的短期链接——
 * 因为 RN 的 <Image> 带不了 Authorization 头，只能靠签名 URL。
 */
export function CloudPhoto({
  errorId,
  localUri,
  hasCloud,
  style,
  fallbackStyle,
  resizeMode = 'contain',
}: {
  errorId: string;
  localUri?: string;
  hasCloud?: boolean;
  style?: object;
  fallbackStyle?: object;
  resizeMode?: 'contain' | 'cover';
}) {
  const local = localUri && !/^https?:/i.test(localUri) ? localUri : null;
  const [remote, setRemote] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    if (local || !hasCloud || !isLoggedIn()) {
      setRemote(null);
      return () => {
        alive = false;
      };
    }
    let cancelled = false;
    api
      .photoHref(errorId)
      .then((href) => {
        if (!cancelled && alive) setRemote(href);
      })
      .catch(() => {
        if (!cancelled && alive) setFailed(true);
      });
    return () => {
      cancelled = true;
      alive = false;
    };
  }, [errorId, local, hasCloud]);

  const source = local ? { uri: local } : remote ? { uri: remote } : null;
  if (!source) {
    return (
      <View style={[style, fallbackStyle, styles.placeholder]}>
        <Text style={styles.placeholderText}>
          {hasCloud ? (failed ? '照片加载失败' : '正在取回照片…') : '本机没有这张照片'}
        </Text>
      </View>
    );
  }
  return (
    <Image
      source={source}
      style={style}
      resizeMode={resizeMode}
      onError={() => setFailed(true)}
    />
  );
}

const styles = {
  placeholder: {
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: '#F6F1E7',
    borderRadius: 12,
  },
  placeholderText: { fontSize: 12, color: colors.muted },
};
