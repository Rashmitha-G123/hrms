import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  StatusBar,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { fetchUnreadCountApi } from '../../services/notificationService';
import { SidebarDrawer } from './SidebarDrawer';

const IMAGE_BASE_URL = 'https://workspace-api.genmindz.in';

const resolveAvatarUrl = (path?: string | null): string | undefined => {
  if (!path) return undefined;
  const trimmed = String(path).trim();
  if (!trimmed) return undefined;
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('file://') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  const clean = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed;
  return `${IMAGE_BASE_URL}/${clean}`;
};

const getInitials = (name?: string) => {
  const parts = String(name || 'U').trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return String(name || 'U').slice(0, 2).toUpperCase();
};

export interface AppTopHeaderProps {
  user?: any;
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  showSettings?: boolean;
  rightExtra?: React.ReactNode;
  unreadOverride?: number;
}

export const AppTopHeader: React.FC<AppTopHeaderProps> = ({
  user: userProp,
  title,
  subtitle = 'Good to see you again!',
  showBack = true,
  onBack,
  showSettings = false,
  rightExtra,
  unreadOverride,
}) => {
  const router = useRouter();
  const { user: authUser } = useAuth();
  const user = userProp ?? authUser;
  const [unreadCount, setUnreadCount] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const displayName = user?.name || user?.employeePersonal?.fullName || 'User';
  const firstName = displayName.split(' ')[0] || 'User';
  const photoUrl = resolveAvatarUrl(
    user?.employeePersonal?.profilePhoto || user?.profilePhoto || user?.avatar
  );

  useEffect(() => {
    if (typeof unreadOverride === 'number') return;
    let active = true;
    fetchUnreadCountApi()
      .then((res) => {
        if (active && typeof res?.count === 'number') {
          setUnreadCount(res.count);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [unreadOverride]);

  const badgeCount = typeof unreadOverride === 'number' ? unreadOverride : unreadCount;

  const handleBackPress = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <>
      <LinearGradient
        colors={['#F2EFFD', '#F7F7FC']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={s.wrap}
      >
        <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
        <View style={s.row}>
          <TouchableOpacity
            onPress={showBack ? handleBackPress : () => setSidebarOpen(true)}
            style={s.menuBtn}
            activeOpacity={0.75}
          >
            <Ionicons
              name={showBack ? 'arrow-back' : 'menu-outline'}
              size={22}
              color="#0F172A"
            />
          </TouchableOpacity>

        <View style={s.greetingWrap}>
          <Text style={s.greetingTitle} numberOfLines={1}>
            {title || `Hi, ${firstName} 👋`}
          </Text>
          <Text style={s.greetingSub} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>

        <View style={s.rightRow}>
          {rightExtra}

          {showSettings && (
            <TouchableOpacity
              onPress={() => router.push('/settings' as any)}
              style={s.iconBtn}
              activeOpacity={0.75}
            >
              <Ionicons name="options-outline" size={20} color="#334155" />
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => router.push('/notifications' as any)}
            style={s.iconBtn}
            activeOpacity={0.75}
          >
            <Ionicons name="notifications-outline" size={21} color="#0F172A" />
            {badgeCount > 0 && (
              <View style={s.badge}>
                <Text style={s.badgeTxt}>{badgeCount > 99 ? '99+' : badgeCount}</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/(tabs)/profile' as any)}
            style={s.avatarWrap}
            activeOpacity={0.85}
          >
            {photoUrl && !imgFailed ? (
              <Image
                source={{ uri: photoUrl }}
                style={s.avatarImg}
                onError={() => setImgFailed(true)}
              />
            ) : (
              <View style={s.avatarFallback}>
                <Text style={s.avatarInitials}>{getInitials(displayName)}</Text>
              </View>
            )}
            <View style={s.onlineDot} />
          </TouchableOpacity>
        </View>
      </View>
      </LinearGradient>
      <SidebarDrawer visible={sidebarOpen} onClose={() => setSidebarOpen(false)} />
    </>
  );
};

const s = StyleSheet.create({
  wrap: {
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 10 : 52,
    paddingBottom: 12,
    paddingHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  menuBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderWidth: 1,
    borderColor: '#ECEBF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  greetingWrap: {
    flex: 1,
  },
  greetingTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  greetingSub: {
    fontSize: 11,
    fontWeight: '400',
    color: '#64748B',
    marginTop: 1,
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 1,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#7C3AED',
    borderWidth: 1.5,
    borderColor: '#F7F7FC',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeTxt: {
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  avatarWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    position: 'relative',
  },
  avatarImg: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: '#DDD6FE',
  },
  avatarFallback: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F3EEFF',
    borderWidth: 1.5,
    borderColor: '#DDD6FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 13,
    fontWeight: '700',
    color: '#7C3AED',
  },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#10B981',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
});
