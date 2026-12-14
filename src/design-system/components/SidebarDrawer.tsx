import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Animated,
  Dimensions,
  ScrollView,
  Image,
  Platform,
  ActivityIndicator,
  TouchableWithoutFeedback,
} from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { Shadow } from '../tokens';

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

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

interface SidebarItem {
  id: string;
  label: string;
  icon: IoniconName;
  color: string;
  route: string;
  matchPaths: string[];
  module?: string;
  section: 'MAIN' | 'WORKFORCE' | 'OPERATIONS' | 'ACCOUNT';
}

// Uses the exact same module keys & permission condition as MoreScreen (!item.module || canViewModule(item.module))
const SIDEBAR_ITEMS: SidebarItem[] = [
  {
    id: 'home',
    label: 'Dashboard',
    icon: 'home-outline',
    color: '#7C3AED',
    route: '/(tabs)',
    matchPaths: ['/', '/index', '/(tabs)'],
    section: 'MAIN',
  },
  {
    id: 'attendance',
    label: 'Attendance',
    icon: 'time-outline',
    color: '#EF4444',
    route: '/(tabs)/attendance',
    matchPaths: ['/attendance'],
    module: 'attendance',
    section: 'MAIN',
  },
  {
    id: 'leaves',
    label: 'Leaves',
    icon: 'calendar-outline',
    color: '#10B981',
    route: '/(tabs)/leaves',
    matchPaths: ['/leaves'],
    module: 'leaves',
    section: 'MAIN',
  },
  {
    id: 'announcements',
    label: 'Announcements',
    icon: 'megaphone-outline',
    color: '#F59E0B',
    route: '/(tabs)/announcements',
    matchPaths: ['/announcements'],
    module: 'announcements',
    section: 'MAIN',
  },
  {
    id: 'employees',
    label: 'Employees',
    icon: 'people-outline',
    color: '#F59E0B',
    route: '/(tabs)/employees',
    matchPaths: ['/employees', '/employee-detail', '/employees-form'],
    module: 'employees',
    section: 'WORKFORCE',
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: 'briefcase-outline',
    color: '#0EA5E9',
    route: '/(tabs)/projects',
    matchPaths: ['/projects', '/project-detail', '/projects-form'],
    module: 'projects',
    section: 'OPERATIONS',
  },
  {
    id: 'tasks',
    label: 'Tasks',
    icon: 'checkmark-circle-outline',
    color: '#3B82F6',
    route: '/(tabs)/tasks',
    matchPaths: ['/tasks'],
    module: 'tasks',
    section: 'OPERATIONS',
  },
  {
    id: 'companies',
    label: 'Companies',
    icon: 'business-outline',
    color: '#0284C7',
    route: '/(tabs)/companies',
    matchPaths: ['/companies', '/company-detail', '/companies-form'],
    module: 'companies',
    section: 'OPERATIONS',
  },
  {
    id: 'leads',
    label: 'Leads',
    icon: 'person-add-outline',
    color: '#10B981',
    route: '/(tabs)/leads',
    matchPaths: ['/leads', '/leads-form'],
    module: 'leads',
    section: 'OPERATIONS',
  },
  {
    id: 'expenses',
    label: 'Expenses',
    icon: 'wallet-outline',
    color: '#8B5CF6',
    route: '/(tabs)/expenses',
    matchPaths: ['/expenses'],
    module: 'expenses',
    section: 'WORKFORCE',
  },
  {
    id: 'payroll',
    label: 'Payroll',
    icon: 'cash-outline',
    color: '#10B981',
    route: '/payroll',
    matchPaths: ['/payroll'],
    module: 'payroll',
    section: 'WORKFORCE',
  },
  {
    id: 'chat',
    label: 'Messages',
    icon: 'chatbubbles-outline',
    color: '#6366F1',
    route: '/(tabs)/chat',
    matchPaths: ['/chat'],
    module: 'chat',
    section: 'WORKFORCE',
  },
  {
    id: 'profile',
    label: 'My Profile',
    icon: 'person-outline',
    color: '#6366F1',
    route: '/(tabs)/profile',
    matchPaths: ['/profile'],
    section: 'ACCOUNT',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    icon: 'notifications-outline',
    color: '#7C3AED',
    route: '/notifications',
    matchPaths: ['/notifications'],
    section: 'ACCOUNT',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: 'settings-outline',
    color: '#64748B',
    route: '/settings',
    matchPaths: ['/settings'],
    section: 'ACCOUNT',
  },
];

export interface SidebarDrawerProps {
  visible: boolean;
  onClose: () => void;
}

export const SidebarDrawer: React.FC<SidebarDrawerProps> = ({ visible, onClose }) => {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { user, role, canViewModule, logout } = useAuth();

  const screenWidth = Dimensions.get('window').width;
  const drawerWidth = Math.min(Math.round(screenWidth * 0.82), 316);

  const [mounted, setMounted] = useState(visible);
  const [imgFailed, setImgFailed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const slideAnim = useRef(new Animated.Value(-drawerWidth)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const useNative = Platform.OS !== 'web';
    if (visible) {
      setMounted(true);
      slideAnim.setValue(-drawerWidth);
      fadeAnim.setValue(0);
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 240,
          useNativeDriver: useNative,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 240,
          useNativeDriver: useNative,
        }),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -drawerWidth,
          duration: 200,
          useNativeDriver: useNative,
        }),
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: useNative,
        }),
      ]).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, drawerWidth]);

  // Exact same permission condition as MoreScreen: !item.module || canViewModule(item.module)
  const accessibleItems = useMemo(
    () => SIDEBAR_ITEMS.filter((item) => !item.module || canViewModule(item.module)),
    [canViewModule]
  );

  const displayName = user?.name || user?.employeePersonal?.fullName || 'User';
  const emailOrId = user?.email || user?.employeeId || '';
  const roleLabel = (user?.roleRef?.name || role || 'Employee').toUpperCase();
  const photoUrl = resolveAvatarUrl(
    user?.employeePersonal?.profilePhoto || user?.profilePhoto || user?.avatar
  );

  const isRouteActive = (item: SidebarItem) => {
    if (!pathname) return false;
    if (item.id === 'home') {
      return pathname === '/' || pathname === '/index' || pathname === '/(tabs)';
    }
    return item.matchPaths.some((p) => pathname.includes(p));
  };

  const handleNavigate = (route: string) => {
    onClose();
    setTimeout(() => {
      router.push(route as any);
    }, 120);
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      // ignore error; still redirect to login
    } finally {
      setLoggingOut(false);
      onClose();
      router.replace('/auth/login');
    }
  };

  if (!mounted) return null;

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={s.modalRoot}>
        {/* Backdrop */}
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View style={[s.backdrop, { opacity: fadeAnim }]} />
        </TouchableWithoutFeedback>

        {/* Sliding Drawer Panel */}
        <Animated.View
          style={[
            s.drawer,
            {
              width: drawerWidth,
              transform: [{ translateX: slideAnim }],
              paddingBottom: Math.max(insets.bottom, 14),
            },
          ]}
        >
          {/* Drawer Header: Brand + User Profile Card */}
          <LinearGradient
            colors={['#4F46E5', '#7C3AED']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              s.drawerHeader,
              { paddingTop: Math.max(insets.top, 20) + 12 },
            ]}
          >
            <View style={s.headerBlob} />

            {/* Header Title + Close */}
            <View style={s.brandRow}>
              <Text style={s.brandTitle}>Genmindz HRMS</Text>
              <TouchableOpacity
                onPress={onClose}
                style={s.closeBtn}
                activeOpacity={0.75}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {/* User Identity */}
            <TouchableOpacity
              style={s.userRow}
              activeOpacity={0.85}
              onPress={() => handleNavigate('/(tabs)/profile')}
            >
              <View style={s.avatarWrap}>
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
              </View>

              <View style={s.userInfo}>
                <Text style={s.userName} numberOfLines={1}>
                  {displayName}
                </Text>
                {!!emailOrId && (
                  <Text style={s.userSub} numberOfLines={1}>
                    {emailOrId}
                  </Text>
                )}
                <View style={s.roleBadge}>
                  <Text style={s.roleTxt}>{roleLabel}</Text>
                </View>
              </View>

              <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.75)" />
            </TouchableOpacity>
          </LinearGradient>

          {/* Scrollable Navigation Items */}
          <ScrollView
            style={s.navScroll}
            contentContainerStyle={s.navContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={s.sectionList}>
              {accessibleItems.map((item) => {
                const active = isRouteActive(item);
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[s.navItem, active && s.navItemActive]}
                    onPress={() => handleNavigate(item.route)}
                    activeOpacity={0.75}
                  >
                    {active && <View style={s.activeBar} />}
                    <View
                      style={[
                        s.navIconBox,
                        {
                          backgroundColor: active ? '#7C3AED' : `${item.color}16`,
                        },
                      ]}
                    >
                      <Ionicons
                        name={item.icon}
                        size={18}
                        color={active ? '#FFFFFF' : item.color}
                      />
                    </View>
                    <Text
                      style={[s.navLabel, active && s.navLabelActive]}
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                    <Ionicons
                      name="chevron-forward"
                      size={14}
                      color={active ? '#7C3AED' : '#CBD5E1'}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          {/* Pinned Bottom Footer with Logout Button */}
          <View style={s.drawerFooter}>
            <TouchableOpacity
              style={[s.logoutBtn, loggingOut && { opacity: 0.7 }]}
              onPress={handleLogout}
              disabled={loggingOut}
              activeOpacity={0.85}
            >
              {loggingOut ? (
                <ActivityIndicator size="small" color="#EF4444" />
              ) : (
                <>
                  <View style={s.logoutIconWrap}>
                    <Ionicons name="log-out-outline" size={18} color="#EF4444" />
                  </View>
                  <Text style={s.logoutTxt}>Logout</Text>
                </>
              )}
            </TouchableOpacity>
            <Text style={s.versionTxt}>Genmindz HRMS • v1.0.0</Text>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const s = StyleSheet.create({
  modalRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  drawer: {
    height: '100%',
    backgroundColor: '#F7F7FC',
    borderTopRightRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
    ...Shadow.lg,
  },
  drawerHeader: {
    paddingHorizontal: 16,
    paddingBottom: 18,
    overflow: 'hidden',
  },
  headerBlob: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(255,255,255,0.1)',
    top: -50,
    right: -40,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  brandTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  avatarWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    position: 'relative',
  },
  avatarImg: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  avatarFallback: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#F3EEFF',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 15,
    fontWeight: '700',
    color: '#7C3AED',
  },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#6D28D9',
  },
  userInfo: {
    flex: 1,
    minWidth: 0,
  },
  userName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  userSub: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.82)',
    marginTop: 1,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    marginTop: 5,
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  roleTxt: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  navScroll: {
    flex: 1,
  },
  navContent: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 16,
  },
  sectionList: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 6,
    borderWidth: 1,
    borderColor: '#ECEBF5',
    gap: 2,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 12,
    gap: 10,
    position: 'relative',
  },
  navItemActive: {
    backgroundColor: '#F3EEFF',
  },
  activeBar: {
    position: 'absolute',
    left: 2,
    top: 8,
    bottom: 8,
    width: 3,
    borderRadius: 2,
    backgroundColor: '#7C3AED',
  },
  navIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navLabel: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#334155',
  },
  navLabelActive: {
    color: '#7C3AED',
    fontWeight: '700',
  },
  drawerFooter: {
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#ECEBF5',
    backgroundColor: '#FFFFFF',
    gap: 8,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  logoutIconWrap: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutTxt: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#EF4444',
  },
  versionTxt: {
    textAlign: 'center',
    fontSize: 10.5,
    color: '#94A3B8',
    fontWeight: '500',
  },
});
