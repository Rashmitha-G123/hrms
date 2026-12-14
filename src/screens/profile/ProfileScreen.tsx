import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform, StatusBar, ActivityIndicator, Image } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Typography, Spacing, Radius, Shadow } from '../../design-system/tokens';
import { AppTopHeader } from '../../design-system/components/AppTopHeader';
import { Card } from '../../design-system/components/Card';
import { fetchProfile, logoutApi } from '../../services/authService';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

const MENU_ITEMS: { iconName: IoniconName; label: string; route: string; color: string }[] = [
  { iconName: 'person-outline', label: 'Personal Information', route: '/profile/personal', color: Colors.primary },
  { iconName: 'briefcase-outline', label: 'Employment Details', route: '/profile/employment', color: Colors.accent },
  { iconName: 'card-outline', label: 'Bank Details', route: '/profile/bank', color: Colors.success },
  { iconName: 'shield-checkmark-outline', label: 'Statutory Compliance', route: '/profile/statutory', color: Colors.success },
  { iconName: 'document-text-outline', label: 'Documents', route: '/profile/documents', color: Colors.warning },
  // { iconName: 'lock-closed-outline', label: 'Security & Password', route: '/settings/security', color: Colors.danger },
  // { iconName: 'notifications-outline', label: 'Notification Preferences', route: '/settings/notifications', color: Colors.info },
  // { iconName: 'settings-outline', label: 'App Settings', route: '/settings', color: Colors.gray600 },
];

export default function ProfileScreen() {
  const router = useRouter();
  const [profile, setProfile] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);

  const loadProfile = React.useCallback(async () => {
    try {
      const data = await fetchProfile();
      if (data && data.user) {
        setProfile(data.user);
      }
    } catch (err) {
      console.warn('Failed to fetch profile from API:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      loadProfile();
    }, [loadProfile])
  );

  const handleLogout = async () => {
    try {
      await logoutApi();
    } catch (err) {
      console.warn('Failed to logout via API:', err);
    }
    router.replace('/auth/login');
  };

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background }}>
        <StatusBar barStyle="dark-content" />
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={{ marginTop: 10, color: Colors.gray500, fontSize: 13 }}>Loading Profile...</Text>
      </View>
    );
  }

  const isSuperAdmin = profile?.role === 'superadmin';

  const name = profile?.name || 'User Profile';
  const initials = name ? name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() : 'UP';
  const designation = profile?.employmentDetails?.designation?.name || profile?.designation || 'Employee';
  const department = profile?.employmentDetails?.department?.name || profile?.department || 'Department';
  const employeeId = profile?.employeeId || '';
  const reportingManager = profile?.employmentDetails?.reportingManager && typeof profile.employmentDetails.reportingManager === 'object'
    ? profile.employmentDetails.reportingManager.name
    : profile?.employmentDetails?.reportingManager || '';

  const rawJoinDate = profile?.employmentDetails?.dateOfJoining || profile?.dateOfJoining || '';

  const formatJoinedDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (!isNaN(d.getTime())) {
        const day = String(d.getDate()).padStart(2, '0');
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const monthName = months[d.getMonth()];
        const year = d.getFullYear();
        return `${day} ${monthName} ${year}`;
      }
    } catch (e) {
      // fallback
    }
    return dateStr;
  };

  const joinedDate = formatJoinedDate(rawJoinDate);

  const allInfoRows: { iconName: IoniconName; label: string; value: string }[] = [
    { iconName: 'id-card-outline', label: 'Employee ID', value: employeeId },
    { iconName: 'briefcase-outline', label: 'Designation', value: designation },
    { iconName: 'business-outline', label: 'Department', value: department },
    { iconName: 'calendar-outline', label: 'Joined', value: joinedDate },
    { iconName: 'person-outline', label: 'Reports to', value: reportingManager },
    { iconName: 'location-outline', label: 'Location', value: profile?.employmentDetails?.workLocation || profile?.location || '' },
    { iconName: 'mail-outline', label: 'Email', value: profile?.email || profile?.employeePersonal?.emailAddress || '' },
    { iconName: 'call-outline', label: 'Phone', value: profile?.employeePersonal?.contactNumber || profile?.phone || '' },
  ];

  const SUPERADMIN_HIDDEN_LABELS = ['Designation', 'Department', 'Reports to'];
  const infoRows = isSuperAdmin
    ? allInfoRows.filter(r => !SUPERADMIN_HIDDEN_LABELS.includes(r.label))
    : allInfoRows;

  const rawPhoto = profile?.employeePersonal?.profilePhoto || profile?.profilePhoto;
  const photoUrl = rawPhoto
    ? (String(rawPhoto).startsWith('http') ? rawPhoto : `https://workspace-api.genmindz.in/${String(rawPhoto).replace(/^\//, '')}`)
    : undefined;
  const workLocation = profile?.employmentDetails?.workLocation || profile?.location || '-';
  const emailAddr = profile?.email || profile?.employeePersonal?.emailAddress || '-';

  return (
    <View style={styles.container}>
      <AppTopHeader showBack={false} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Hero Card matching Screenshot 13 */}
        <View style={[styles.profileHeroCard, Shadow.sm]}>
          <LinearGradient
            colors={['#3B82F6', '#7C3AED']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroBanner}
          >
            <View style={styles.heroCircle1} />
            <View style={styles.heroCircle2} />

            <View style={styles.heroTopActions}>
              <View style={styles.heroAvatarWrap}>
                {photoUrl ? (
                  <Image source={{ uri: photoUrl }} style={styles.heroAvatarImg} />
                ) : (
                  <View style={styles.heroAvatarFallback}>
                    <Text style={styles.heroAvatarTxt}>{initials}</Text>
                  </View>
                )}
                <TouchableOpacity style={styles.cameraBtn} onPress={() => router.push('/profile/personal')}>
                  <Ionicons name="camera-outline" size={13} color="#7C3AED" />
                </TouchableOpacity>
              </View>

              <View style={styles.heroInfoCol}>
                <View style={styles.heroNameRow}>
                  <Text style={styles.heroName} numberOfLines={1}>{name}</Text>
                  <TouchableOpacity
                    style={styles.editProfileBtn}
                    onPress={() => router.push('/profile/personal')}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="create-outline" size={14} color="#7C3AED" />
                    <Text style={styles.editProfileTxt}>Edit</Text>
                  </TouchableOpacity>
                </View>
                {!isSuperAdmin && <Text style={styles.heroDesignation} numberOfLines={1}>{designation}</Text>}
                <View style={styles.heroPillRow}>
                  {employeeId ? (
                    <View style={styles.empCodePill}>
                      <Text style={styles.empCodeTxt}>{employeeId}</Text>
                    </View>
                  ) : null}
                  <View style={styles.activePill}>
                    <View style={styles.activeDot} />
                    <Text style={styles.activePillTxt}>Active</Text>
                  </View>
                </View>
              </View>
            </View>
          </LinearGradient>

          {/* 4-column summary tray matching Screenshot 13 */}
          <View style={styles.summaryTray}>
            <View style={styles.trayItem}>
              <View style={[styles.trayIcon, { backgroundColor: '#EFF6FF' }]}>
                <Ionicons name="business-outline" size={14} color="#3B82F6" />
              </View>
              <Text style={styles.trayLabel}>Department</Text>
              <Text style={styles.trayVal} numberOfLines={1}>{isSuperAdmin ? 'Admin' : department}</Text>
            </View>
            <View style={styles.trayItem}>
              <View style={[styles.trayIcon, { backgroundColor: '#F3EEFF' }]}>
                <Ionicons name="location-outline" size={14} color="#7C3AED" />
              </View>
              <Text style={styles.trayLabel}>Location</Text>
              <Text style={styles.trayVal} numberOfLines={1}>{workLocation}</Text>
            </View>
            <View style={styles.trayItem}>
              <View style={[styles.trayIcon, { backgroundColor: '#ECFDF5' }]}>
                <Ionicons name="calendar-outline" size={14} color="#10B981" />
              </View>
              <Text style={styles.trayLabel}>Joined</Text>
              <Text style={styles.trayVal} numberOfLines={1}>{joinedDate || '-'}</Text>
            </View>
          </View>
        </View>

        <Card style={styles.infoCard}>
          <Text style={styles.sectionHeading}>Personal & Work Info</Text>
          <Text style={styles.sectionSub}>View your core workspace and contact details</Text>
          {infoRows.map((row, i) => {
            const tintPalette = [
              { bg: '#EFF6FF', color: '#3B82F6' },
              { bg: '#FFF1F2', color: '#E11D48' },
              { bg: '#F3EEFF', color: '#7C3AED' },
              { bg: '#ECFDF5', color: '#10B981' },
              { bg: '#FFFBEB', color: '#D97706' },
            ][i % 5];
            return (
              <View key={row.label} style={[styles.infoRow, i < infoRows.length - 1 && styles.infoRowBorder]}>
                <View style={[styles.infoIconBox, { backgroundColor: tintPalette.bg }]}>
                  <Ionicons name={row.iconName} size={15} color={tintPalette.color} />
                </View>
                <Text style={styles.infoLabel}>{row.label}</Text>
                <View style={styles.infoPill}>
                  <Text style={styles.infoValue} numberOfLines={1}>{row.value || '-'}</Text>
                </View>
              </View>
            );
          })}
        </Card>

        {!isSuperAdmin && (
          <Card style={styles.menuCard}>
            <Text style={styles.sectionHeading}>Profile Sections</Text>
            <Text style={styles.sectionSub}>Manage your employment, bank and statutory details</Text>
            {MENU_ITEMS.map((item, i) => (
              <TouchableOpacity
                key={item.label}
                style={[styles.menuItem, i < MENU_ITEMS.length - 1 && styles.infoRowBorder]}
                onPress={() => router.push(item.route as any)}
                activeOpacity={0.75}
              >
                <View style={[styles.menuIconBox, { backgroundColor: `${item.color}18` }]}>
                  <Ionicons name={item.iconName} size={17} color={item.color} />
                </View>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Ionicons name="chevron-forward" size={17} color="#94A3B8" />
              </TouchableOpacity>
            ))}
          </Card>
        )}

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.85}>
          <Ionicons name="log-out-outline" size={19} color="#EF4444" />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>

        <Text style={styles.version}>Genmindz HRMS • {emailAddr}</Text>
        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F7FC' },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 6 },

  profileHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#ECEBF5',
    marginBottom: 14,
  },
  heroBanner: {
    padding: 16,
    overflow: 'hidden',
  },
  heroCircle1: { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.12)', top: -80, right: -50 },
  heroCircle2: { position: 'absolute', width: 130, height: 130, borderRadius: 65, backgroundColor: 'rgba(255,255,255,0.08)', bottom: -50, left: -30 },
  heroTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  heroNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroAvatarWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    backgroundColor: '#F3EEFF',
    position: 'relative',
  },
  heroAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 31,
  },
  heroAvatarFallback: {
    width: '100%',
    height: '100%',
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatarTxt: {
    fontSize: 22,
    fontWeight: '700',
    color: '#7C3AED',
  },
  cameraBtn: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#DDD6FE',
  },
  heroName: { flex: 1, minWidth: 0, fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  heroDesignation: { fontSize: 12, color: 'rgba(255,255,255,0.88)', marginTop: 2 },
  heroPillRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  empCodePill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  empCodeTxt: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16,185,129,0.22)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  activeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#34D399' },
  activePillTxt: { fontSize: 10, fontWeight: '700', color: '#ECFDF5' },
  editProfileBtn: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  editProfileTxt: { fontSize: 11, fontWeight: '700', color: '#7C3AED' },

  summaryTray: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 10,
    backgroundColor: '#FFFFFF',
  },
  trayItem: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  trayIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  trayLabel: { fontSize: 10, fontWeight: '500', color: '#64748B' },
  trayVal: { fontSize: 11, fontWeight: '700', color: '#0F172A', marginTop: 1 },

  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#ECEBF5',
    marginBottom: 14,
  },
  menuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#ECEBF5',
    marginBottom: 16,
  },
  sectionHeading: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  sectionSub: { fontSize: 11, color: '#64748B', marginTop: 2, marginBottom: 12 },

  infoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
  infoRowBorder: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  infoIconBox: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  infoLabel: { fontSize: 12, fontWeight: '500', color: '#64748B', flex: 0.85 },
  infoPill: {
    flex: 1.25,
    backgroundColor: '#F8FAFC',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  infoValue: { fontSize: 12, color: '#0F172A', fontWeight: '600' },

  menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11 },
  menuIconBox: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  menuLabel: { flex: 1, fontSize: 14, color: '#0F172A', fontWeight: '600' },

  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 14,
    paddingVertical: 13,
    gap: 8,
    marginBottom: 12,
  },
  logoutText: { fontSize: 14, fontWeight: '700', color: '#EF4444' },
  version: { textAlign: 'center', fontSize: 11, color: '#94A3B8', marginBottom: Spacing[3] },
});
