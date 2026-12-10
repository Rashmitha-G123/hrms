import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
  StatusBar,
  RefreshControl,
  TextInput,
  Modal,
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Share,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Typography, Spacing, Radius, Shadow, IconBox } from '../../design-system/tokens';
import { useAuth } from '../../context/AuthContext';
import {
  ClientCompany,
  fetchCompaniesApi,
  deleteCompanyApi,
  exportCompaniesApi,
  fetchCompanyProjectsApi,
  updateProjectStatusApi,
  filterProjectsForCompany,
  resolveMediaUrl,
} from '../../services/companyService';

const { width: SCREEN_W } = Dimensions.get('window');
const CARD_W = (SCREEN_W - 16 * 2 - 10) / 2;

const formatINR = (num?: number) => {
  const n = Number(num || 0);
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
};

const PROJECT_STATUSES: Array<'in_progress' | 'completed' | 'pending' | 'on_hold'> = [
  'in_progress',
  'completed',
  'pending',
  'on_hold',
];

const getProjectStatusBadge = (status?: string) => {
  const s = (status || 'in_progress').toLowerCase();
  if (s === 'completed') return { bg: '#D1FAE5', border: '#A7F3D0', text: '#059669' };
  if (s === 'on_hold') return { bg: '#FEE2E2', border: '#FECACA', text: '#DC2626' };
  if (s === 'pending') return { bg: '#FEF3C7', border: '#FDE68A', text: '#D97706' };
  return { bg: '#EFF6FF', border: '#BFDBFE', text: Colors.primary };
};

export default function CompaniesScreen() {
  const router = useRouter();
  const { hasPermission, hasAnyPermission } = useAuth();

  const canViewCompany = hasAnyPermission(['company.view', 'company.overview']);
  const canCreateCompany = hasPermission('company.create');
  const canEditCompany = hasPermission('company.edit');
  const canDeleteCompany = hasPermission('company.delete');
  const canViewProjects = hasPermission('project.view');
  const canEditProject = hasPermission('project.edit');

  // ── Client Companies State ──────────────────────────────────────────────────
  const [companies, setCompanies] = useState<ClientCompany[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | 'Company' | 'Individual'>('All');
  const [page, setPage] = useState(1);
  const [totalCompanies, setTotalCompanies] = useState(0);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const limit = 10;

  // Export Bottom Sheet
  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Company Projects Drawer (Spec 1.6 & 1.7)
  const [projectsDrawerCompany, setProjectsDrawerCompany] = useState<ClientCompany | null>(null);
  const [drawerProjects, setDrawerProjects] = useState<any[]>([]);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerPage, setDrawerPage] = useState(1);
  const [drawerTotal, setDrawerTotal] = useState(0);
  const drawerLimit = 6;

  // Inline Project Status Picker inside Drawer
  const [statusTargetProject, setStatusTargetProject] = useState<any>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Delete Confirmation Bottom Sheet (works on Web + iOS + Android)
  const [deleteTargetCompany, setDeleteTargetCompany] = useState<ClientCompany | null>(null);
  const [deleting, setDeleting] = useState(false);

  // ── Fetch Client Companies ──────────────────────────────────────────────────
  const loadCompanies = useCallback(
    async (pageNum = page, isPull = false) => {
      if (!canViewCompany) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (!isPull) setLoading(true);
      try {
        const res = await fetchCompaniesApi({
          page: pageNum,
          limit,
          search: searchQuery.trim(),
        });
        setCompanies(res.items || []);
        setTotalCompanies(res.total ?? 0);
        setTotalRevenue(res.totalRevenue ?? 0);
      } catch (err: any) {
        console.warn('Error fetching companies:', err?.message);
        setCompanies([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, searchQuery, canViewCompany]
  );

  useFocusEffect(
    useCallback(() => {
      loadCompanies(page, false);
    }, [page, loadCompanies])
  );

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      loadCompanies(1, false);
    }, 350);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const onRefresh = () => {
    setRefreshing(true);
    loadCompanies(page, true);
  };

  // Filtered list (local type filter on fetched items)
  const filteredCompanies = useMemo(() => {
    if (typeFilter === 'All') return companies;
    return companies.filter(
      (c) => (c.companyType || 'Company').toLowerCase() === typeFilter.toLowerCase()
    );
  }, [companies, typeFilter]);

  const withProjectsCount = useMemo(
    () => companies.filter((c) => (c.projectCount ?? c.projects ?? 0) > 0).length,
    [companies]
  );
  const corporateCount = useMemo(
    () => companies.filter((c) => (c.companyType || 'Company').toLowerCase() !== 'individual').length,
    [companies]
  );

  const clientStatsCards = [
    {
      label: 'Total Companies',
      value: totalCompanies,
      icon: 'business-outline',
      color: '#428DFF',
      bgColor: '#EAF2FF',
      filter: 'All' as const,
    },
    {
      label: 'Total Revenue',
      value: formatINR(totalRevenue),
      icon: 'cash-outline',
      color: '#10B981',
      bgColor: '#E6FAEE',
      filter: 'All' as const,
    },
    {
      label: 'Corporate',
      value: corporateCount,
      icon: 'briefcase-outline',
      color: '#6366F1',
      bgColor: '#EEF2FF',
      filter: 'Company' as const,
    },
    {
      label: 'With Projects',
      value: withProjectsCount,
      icon: 'folder-open-outline',
      color: '#FFA05D',
      bgColor: '#FFF5E6',
      filter: 'Individual' as const,
    },
  ];

  // ── Handlers ────────────────────────────────────────────────────────────────
  const handleDeleteCompany = (comp: ClientCompany) => {
    setDeleteTargetCompany(comp);
  };

  const confirmDeleteCompany = async () => {
    if (!deleteTargetCompany) return;
    setDeleting(true);
    try {
      await deleteCompanyApi(deleteTargetCompany._id);
      const nextPage = companies.length === 1 && page > 1 ? page - 1 : page;
      if (nextPage !== page) setPage(nextPage);
      setDeleteTargetCompany(null);
      await loadCompanies(nextPage, true);
      Alert.alert('Deleted', 'Client company deleted successfully.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to delete company.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async (format: 'csv' | 'xlsx') => {
    setExporting(true);
    try {
      const { blob, text, filename } = await exportCompaniesApi(format, searchQuery.trim());
      setExportModalVisible(false);
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } else if (format === 'csv' && text) {
        await Share.share({ message: text, title: filename });
      } else {
        Alert.alert(
          'Export Ready',
          `Companies exported (${filename}). On mobile, use CSV to share or save directly.`
        );
      }
    } catch (err: any) {
      Alert.alert('Export Error', err?.message || 'Failed to export companies.');
    } finally {
      setExporting(false);
    }
  };

  // Company Projects Drawer handlers
  const loadDrawerProjects = async (companyId: string, pageNum: number, compObj?: ClientCompany | null) => {
    setDrawerLoading(true);
    try {
      const res = await fetchCompanyProjectsApi(companyId, pageNum, drawerLimit);
      const rawItems = res.items || [];
      const scoped = filterProjectsForCompany(rawItems, companyId, compObj || res.company);
      setDrawerProjects(scoped);
      setDrawerTotal(
        scoped.length !== rawItems.length ? scoped.length : (res.total ?? scoped.length)
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to load company projects.');
      setDrawerProjects([]);
    } finally {
      setDrawerLoading(false);
    }
  };

  const openProjectsDrawer = (comp: ClientCompany) => {
    if (!canViewProjects) {
      Alert.alert('Permission Required', 'You need project.view permission to inspect projects.');
      return;
    }
    setProjectsDrawerCompany(comp);
    setDrawerPage(1);
    setDrawerProjects([]);
    loadDrawerProjects(comp._id, 1, comp);
  };

  const handleChangeProjectStatus = async (
    nextStatus: 'in_progress' | 'completed' | 'pending' | 'on_hold'
  ) => {
    if (!statusTargetProject) return;
    setStatusUpdating(true);
    try {
      await updateProjectStatusApi(statusTargetProject._id, nextStatus);
      setStatusTargetProject(null);
      if (projectsDrawerCompany) {
        loadDrawerProjects(projectsDrawerCompany._id, drawerPage);
      }
      loadCompanies(page, true);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to update project status.');
    } finally {
      setStatusUpdating(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCompanies / limit));
  const drawerTotalPages = Math.max(1, Math.ceil(drawerTotal / drawerLimit));

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* Header matching Expenses & Attendance */}
      <LinearGradient
        colors={['#2b7eff', '#2b7eff']}
        style={s.header}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <View style={s.blob} />
        <View style={s.headerTop}>
          <TouchableOpacity
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
            style={s.backBtn}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={20} color={Colors.white} />
          </TouchableOpacity>

          <Text style={s.headerTitle} numberOfLines={1}>
            Companies
          </Text>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {canViewCompany && (
              <TouchableOpacity
                style={s.headerAddBtn}
                onPress={() => setExportModalVisible(true)}
                activeOpacity={0.8}
              >
                <Ionicons name="download-outline" size={14} color={Colors.white} />
              </TouchableOpacity>
            )}

            {canCreateCompany && (
              <TouchableOpacity
                style={s.headerAddBtn}
                onPress={() =>
                  router.push({ pathname: '/(tabs)/companies-form', params: { id: '', companyData: '' } } as any)
                }
                activeOpacity={0.85}
              >
                <Ionicons name="add" size={16} color={Colors.white} />
                <Text style={s.headerAddBtnTxt}>Add</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
        <View style={s.curve} />
      </LinearGradient>

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />
        }
      >
        {/* 2x2 Stats Grid */}
        <View style={s.statsGrid}>
          {clientStatsCards.map((item, i) => {
            const isSelected = i === 2 && typeFilter === 'Company';
            return (
              <TouchableOpacity
                key={i}
                style={[
                  s.statCard,
                  { width: CARD_W },
                  Shadow.sm,
                  isSelected && s.statCardSelected,
                ]}
                onPress={() => {
                  if (i === 2) {
                    setTypeFilter(typeFilter === 'Company' ? 'All' : 'Company');
                  } else {
                    setTypeFilter('All');
                  }
                }}
                activeOpacity={0.82}
              >
                <View style={[s.statIconBox, { backgroundColor: item.bgColor }]}>
                  <Ionicons name={item.icon as any} size={20} color={item.color} />
                </View>
                <View style={s.statContent}>
                  <Text style={s.statLabel} numberOfLines={1}>
                    {item.label}
                  </Text>
                  <Text style={s.statValue} numberOfLines={1}>
                    {item.value}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Search Input */}
        <View style={[s.searchBox, Shadow.sm]}>
          <Ionicons name="search-outline" size={18} color="#94A3B8" />
          <TextInput
            style={s.searchInput}
            placeholder="Search by name, company ID or email..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
            onSubmitEditing={() => loadCompanies(1, false)}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>

        {/* Type Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.categoryScroll}
          contentContainerStyle={s.categoryScrollContent}
        >
          {(['All', 'Company', 'Individual'] as const).map((tab) => {
            const active = typeFilter === tab;
            return (
              <TouchableOpacity
                key={tab}
                style={[s.catChip, active && s.catChipActive]}
                onPress={() => setTypeFilter(tab)}
                activeOpacity={0.8}
              >
                <Text style={[s.catChipText, active && s.catChipTextActive]}>
                  {tab === 'All' ? 'All Types' : tab}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* List Header */}
        <View style={s.listHeaderRow}>
          <Text style={s.listSectionTitle}>
            {typeFilter === 'All' ? 'Client Companies' : `${typeFilter} Accounts`}
          </Text>
          <Text style={s.listCountText}>
            Showing {filteredCompanies.length} of {totalCompanies}
          </Text>
        </View>

        {loading ? (
          <View style={s.emptyStateBox}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={s.loadingTxt}>Loading companies...</Text>
          </View>
        ) : filteredCompanies.length === 0 ? (
          <View style={s.emptyStateBox}>
            <View style={s.emptyIconCircle}>
              <Ionicons name="business-outline" size={32} color="#94A3B8" />
            </View>
            <Text style={s.emptyTitle}>No Companies Found</Text>
            <Text style={s.emptySub}>
              {searchQuery
                ? 'Try clearing or adjusting your search query.'
                : 'Register your first client company to track projects, payments, and quotations.'}
            </Text>
            {canCreateCompany && (
              <TouchableOpacity
                style={s.emptyBtn}
                onPress={() =>
                  router.push({ pathname: '/(tabs)/companies-form', params: { id: '', companyData: '' } } as any)
                }
              >
                <Ionicons name="add" size={18} color="#fff" />
                <Text style={s.emptyBtnTxt}>Add Company</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          filteredCompanies.map((comp) => {
            const logoUrl = resolveMediaUrl(comp.logo);
            const projCount = comp.projectCount ?? comp.projects ?? 0;
            return (
              <TouchableOpacity
                key={comp._id}
                style={[s.card, Shadow.sm]}
                onPress={() =>
                  router.push({
                    pathname: '/(tabs)/company-detail',
                    params: { id: comp._id },
                  } as any)
                }
                activeOpacity={0.85}
              >
                <View style={s.cardTopRow}>
                  <View style={s.logoCircle}>
                    {logoUrl ? (
                      <Image source={{ uri: logoUrl }} style={s.logoImg} resizeMode="cover" />
                    ) : (
                      <Text style={s.logoInitials}>
                        {(comp.name || 'C').slice(0, 2).toUpperCase()}
                      </Text>
                    )}
                  </View>

                  <View style={{ flex: 1 }}>
                    <View style={s.badgeLine}>
                      {!!comp.companyId && (
                        <View style={s.codeBadge}>
                          <Text style={s.codeBadgeTxt}>{comp.companyId}</Text>
                        </View>
                      )}
                      <View
                        style={[
                          s.typeBadge,
                          comp.companyType === 'Individual' && {
                            backgroundColor: '#FEF3C7',
                            borderColor: '#FDE68A',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            s.typeBadgeTxt,
                            comp.companyType === 'Individual' && { color: '#D97706' },
                          ]}
                        >
                          {comp.companyType || 'Company'}
                        </Text>
                      </View>
                    </View>
                    <Text style={s.cardTitle} numberOfLines={1}>
                      {comp.name}
                    </Text>
                    <Text style={s.cardSub} numberOfLines={1}>
                      {[comp.industry, comp.city].filter(Boolean).join(' • ') || 'Client Account'}
                    </Text>
                  </View>

                  <Ionicons name="chevron-forward" size={18} color={Colors.gray400} />
                </View>

                {(!!comp.contactPersonName || !!comp.phone || !!comp.email) && (
                  <View style={s.metaRow}>
                    {!!comp.contactPersonName && (
                      <View style={s.metaPill}>
                        <Ionicons name="person-outline" size={12} color={Colors.gray500} />
                        <Text style={s.metaTxt} numberOfLines={1}>
                          {comp.contactPersonName}
                        </Text>
                      </View>
                    )}
                    {!!comp.phone && (
                      <View style={s.metaPill}>
                        <Ionicons name="call-outline" size={12} color={Colors.gray500} />
                        <Text style={s.metaTxt}>{comp.phone}</Text>
                      </View>
                    )}
                    {!comp.phone && !!comp.email && (
                      <View style={s.metaPill}>
                        <Ionicons name="mail-outline" size={12} color={Colors.gray500} />
                        <Text style={s.metaTxt} numberOfLines={1}>
                          {comp.email}
                        </Text>
                      </View>
                    )}
                  </View>
                )}

                <View style={s.cardFooter}>
                  <View style={s.footerMetrics}>
                    <TouchableOpacity
                      style={s.metricChip}
                      onPress={(e) => {
                        e?.stopPropagation?.();
                        openProjectsDrawer(comp);
                      }}
                      activeOpacity={0.75}
                    >
                      <Ionicons name="briefcase-outline" size={13} color={Colors.primary} />
                      <Text style={s.metricTxt}>{projCount} Projects</Text>
                    </TouchableOpacity>
                    <View style={[s.metricChip, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
                      <Ionicons name="cash-outline" size={13} color="#059669" />
                      <Text style={[s.metricTxt, { color: '#059669' }]}>
                        {formatINR(comp.totalCost)}
                      </Text>
                    </View>
                  </View>

                  <View style={s.actionIcons}>
                    {canEditCompany && (
                      <TouchableOpacity
                        style={s.iconActionBtn}
                        onPress={(e) => {
                          e?.stopPropagation?.();
                          router.push({
                            pathname: '/(tabs)/companies-form',
                            params: { id: comp._id, companyData: JSON.stringify(comp) },
                          } as any);
                        }}
                      >
                        <Ionicons name="pencil-outline" size={16} color="#2563EB" />
                      </TouchableOpacity>
                    )}
                    {canDeleteCompany && (
                      <TouchableOpacity
                        style={[s.iconActionBtn, { backgroundColor: '#FEF2F2' }]}
                        onPress={(e) => {
                          e?.stopPropagation?.();
                          handleDeleteCompany(comp);
                        }}
                      >
                        <Ionicons name="trash-outline" size={16} color="#DC2626" />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}

        {/* Pagination */}
        {totalCompanies > limit && (
          <View style={s.paginationRow}>
            <TouchableOpacity
              style={[s.pageBtn, page <= 1 && s.pageBtnDisabled]}
              disabled={page <= 1}
              onPress={() => {
                const p = page - 1;
                setPage(p);
                loadCompanies(p, false);
              }}
            >
              <Ionicons name="chevron-back" size={16} color={page <= 1 ? '#CBD5E1' : Colors.primary} />
              <Text style={[s.pageBtnTxt, page <= 1 && { color: '#CBD5E1' }]}>Prev</Text>
            </TouchableOpacity>
            <Text style={s.pageIndicator}>
              Page {page} of {totalPages}
            </Text>
            <TouchableOpacity
              style={[s.pageBtn, page >= totalPages && s.pageBtnDisabled]}
              disabled={page >= totalPages}
              onPress={() => {
                const p = page + 1;
                setPage(p);
                loadCompanies(p, false);
              }}
            >
              <Text style={[s.pageBtnTxt, page >= totalPages && { color: '#CBD5E1' }]}>Next</Text>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={page >= totalPages ? '#CBD5E1' : Colors.primary}
              />
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* ── Export Bottom Sheet ──────────────────────────────────────────── */}
      <Modal
        visible={exportModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setExportModalVisible(false)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View>
                <Text style={s.modalTitle}>Export Client Companies</Text>
                <Text style={s.modalSub}>
                  Choose a format to export {totalCompanies} companies
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setExportModalVisible(false)}
                style={s.modalClose}
                disabled={exporting}
              >
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            <View style={{ gap: 10, marginBottom: 24 }}>
              <TouchableOpacity
                style={s.exportOptionBtn}
                disabled={exporting}
                onPress={() => handleExport('csv')}
              >
                <View style={[s.exportIconBox, { backgroundColor: '#EAF2FF' }]}>
                  <Ionicons name="document-text-outline" size={18} color={Colors.primary} />
                </View>
                <Text style={s.exportOptionTxt}>Export as CSV (.csv)</Text>
                <Ionicons name="chevron-forward" size={16} color={Colors.gray400} />
              </TouchableOpacity>

              <TouchableOpacity
                style={s.exportOptionBtn}
                disabled={exporting}
                onPress={() => handleExport('xlsx')}
              >
                <View style={[s.exportIconBox, { backgroundColor: '#E6FAEE' }]}>
                  <Ionicons name="grid-outline" size={18} color="#059669" />
                </View>
                <Text style={s.exportOptionTxt}>Export as Excel (.xlsx)</Text>
                <Ionicons name="chevron-forward" size={16} color={Colors.gray400} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Company Projects Drawer (Spec 1.6 & 1.7) ─────────────────────── */}
      <Modal
        visible={Boolean(projectsDrawerCompany)}
        transparent
        animationType="slide"
        onRequestClose={() => setProjectsDrawerCompany(null)}
      >
        <View style={s.modalOverlay}>
          <View style={[s.modalCard, { maxHeight: '85%' }]}>
            <View style={s.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.modalTitle} numberOfLines={1}>
                  {projectsDrawerCompany?.name || 'Company Projects'}
                </Text>
                <Text style={s.modalSub}>
                  {drawerTotal} linked project{drawerTotal === 1 ? '' : 's'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setProjectsDrawerCompany(null)}
                style={s.modalClose}
              >
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            {drawerLoading ? (
              <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={s.loadingTxt}>Loading projects...</Text>
              </View>
            ) : drawerProjects.length === 0 ? (
              <View style={{ paddingVertical: 36, alignItems: 'center' }}>
                <Ionicons name="briefcase-outline" size={40} color={Colors.gray300} />
                <Text style={[s.emptyTitle, { marginTop: 8 }]}>No Projects Found</Text>
                <Text style={s.emptySub}>No projects assigned to this company yet.</Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false} style={{ marginBottom: 14 }}>
                {drawerProjects.map((proj) => {
                  const stBadge = getProjectStatusBadge(proj.status);
                  const devNames = Array.isArray(proj.developers)
                    ? proj.developers.map((d: any) => d.name).filter(Boolean).join(', ')
                    : '';
                  return (
                    <View key={proj._id} style={s.drawerProjCard}>
                      <View style={s.drawerProjTop}>
                        <View style={{ flex: 1 }}>
                          <Text style={s.drawerProjName}>{proj.name}</Text>
                          {!!proj.projectType && (
                            <Text style={s.drawerProjSub}>{proj.projectType}</Text>
                          )}
                        </View>
                        <TouchableOpacity
                          style={[
                            s.drawerStatusPill,
                            { backgroundColor: stBadge.bg, borderColor: stBadge.border },
                          ]}
                          disabled={!canEditProject}
                          onPress={() => setStatusTargetProject(proj)}
                        >
                          <Text style={[s.drawerStatusTxt, { color: stBadge.text }]}>
                            {(proj.status || 'in_progress').replace(/_/g, ' ').toUpperCase()}
                          </Text>
                          {canEditProject && (
                            <Ionicons name="chevron-down" size={11} color={stBadge.text} />
                          )}
                        </TouchableOpacity>
                      </View>

                      <View style={s.drawerProjMeta}>
                        {proj.projectValue !== undefined && (
                          <View style={s.metaPill}>
                            <Ionicons name="cash-outline" size={12} color="#059669" />
                            <Text style={[s.metaTxt, { color: '#059669', fontWeight: '700' }]}>
                              {formatINR(proj.projectValue)}
                            </Text>
                          </View>
                        )}
                        {!!proj.priority && (
                          <View style={s.metaPill}>
                            <Ionicons name="flag-outline" size={12} color={Colors.gray500} />
                            <Text style={s.metaTxt}>{proj.priority}</Text>
                          </View>
                        )}
                        {!!devNames && (
                          <View style={s.metaPill}>
                            <Ionicons name="people-outline" size={12} color={Colors.gray500} />
                            <Text style={s.metaTxt} numberOfLines={1}>
                              {devNames}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  );
                })}

                {drawerTotal > drawerLimit && (
                  <View style={s.paginationRow}>
                    <TouchableOpacity
                      style={[s.pageBtn, drawerPage <= 1 && s.pageBtnDisabled]}
                      disabled={drawerPage <= 1}
                      onPress={() => {
                        const next = drawerPage - 1;
                        setDrawerPage(next);
                        if (projectsDrawerCompany) loadDrawerProjects(projectsDrawerCompany._id, next);
                      }}
                    >
                      <Text style={[s.pageBtnTxt, drawerPage <= 1 && { color: '#CBD5E1' }]}>Prev</Text>
                    </TouchableOpacity>
                    <Text style={s.pageIndicator}>
                      Page {drawerPage} of {drawerTotalPages}
                    </Text>
                    <TouchableOpacity
                      style={[s.pageBtn, drawerPage >= drawerTotalPages && s.pageBtnDisabled]}
                      disabled={drawerPage >= drawerTotalPages}
                      onPress={() => {
                        const next = drawerPage + 1;
                        setDrawerPage(next);
                        if (projectsDrawerCompany) loadDrawerProjects(projectsDrawerCompany._id, next);
                      }}
                    >
                      <Text style={[s.pageBtnTxt, drawerPage >= drawerTotalPages && { color: '#CBD5E1' }]}>
                        Next
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </ScrollView>
            )}

            <TouchableOpacity
              style={s.drawerOverviewBtn}
              onPress={() => {
                const targetId = projectsDrawerCompany?._id;
                setProjectsDrawerCompany(null);
                if (targetId) {
                  router.push({
                    pathname: '/(tabs)/company-detail',
                    params: { id: targetId },
                  } as any);
                }
              }}
            >
              <Ionicons name="analytics-outline" size={16} color="#fff" />
              <Text style={s.drawerOverviewTxt}>Open Full Company Overview</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Inline Project Status Update Sheet ───────────────────────────── */}
      <Modal
        visible={Boolean(statusTargetProject)}
        transparent
        animationType="slide"
        onRequestClose={() => setStatusTargetProject(null)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View>
                <Text style={s.modalTitle}>Update Project Status</Text>
                <Text style={s.modalSub}>{statusTargetProject?.name}</Text>
              </View>
              <TouchableOpacity onPress={() => setStatusTargetProject(null)} style={s.modalClose}>
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>
            <View style={{ gap: 8, marginBottom: 24 }}>
              {PROJECT_STATUSES.map((st) => {
                const active = statusTargetProject?.status === st;
                return (
                  <TouchableOpacity
                    key={st}
                    style={[s.statusOptionRow, active && s.statusOptionRowActive]}
                    disabled={statusUpdating}
                    onPress={() => handleChangeProjectStatus(st)}
                  >
                    <Text style={[s.statusOptionTxt, active && { color: Colors.primary }]}>
                      {st.replace(/_/g, ' ').toUpperCase()}
                    </Text>
                    {active && <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Delete Company Confirmation Sheet ────────────────────────────── */}
      <Modal
        visible={Boolean(deleteTargetCompany)}
        transparent
        animationType="slide"
        onRequestClose={() => !deleting && setDeleteTargetCompany(null)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[s.modalTitle, { color: '#DC2626' }]}>Delete Client Company</Text>
                <Text style={s.modalSub}>This action cannot be undone.</Text>
              </View>
              <TouchableOpacity
                onPress={() => setDeleteTargetCompany(null)}
                style={s.modalClose}
                disabled={deleting}
              >
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            <View style={s.deleteWarnBox}>
              <Ionicons name="warning-outline" size={20} color="#DC2626" />
              <Text style={s.deleteWarnTxt}>
                Are you sure you want to permanently delete{' '}
                <Text style={{ fontWeight: '700' }}>{deleteTargetCompany?.name}</Text>?
              </Text>
            </View>

            <View style={s.deleteActionRow}>
              <TouchableOpacity
                style={s.deleteCancelBtn}
                onPress={() => setDeleteTargetCompany(null)}
                disabled={deleting}
              >
                <Text style={s.deleteCancelTxt}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.deleteConfirmBtn, deleting && { opacity: 0.7 }]}
                onPress={confirmDeleteCompany}
                disabled={deleting}
              >
                {deleting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="trash-outline" size={16} color="#FFFFFF" />
                    <Text style={s.deleteConfirmTxt}>Delete</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F3F4F6' },
  header: {
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 8 : 52,
    paddingHorizontal: Spacing[4],
    paddingBottom: 46,
    overflow: 'hidden',
  },
  blob: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(255,255,255,0.10)',
    top: -70,
    right: -40,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: Typography.fontSize.lg,
    fontWeight: '800',
    color: Colors.white,
    letterSpacing: -0.2,
    flex: 1,
    marginLeft: 12,
  },
  headerAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  headerAddBtnTxt: {
    fontSize: Typography.fontSize.xs,
    fontWeight: '700',
    color: Colors.white,
  },
  curve: {
    position: 'absolute',
    bottom: -1,
    left: 0,
    right: 0,
    height: 36,
    backgroundColor: '#F3F4F6',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  scroll: { flex: 1, marginTop: -24 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 12 },

  // Stats 2x2 Grid
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  statCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  statCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: '#F0F7FF',
  },
  statIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    ...IconBox.shadow as any,
  },
  statContent: { flex: 1 },
  statLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#45556C',
    marginBottom: 3,
  },
  statValue: {
    fontSize: 17,
    fontWeight: '700',
    color: '#163E57',
    letterSpacing: -0.3,
  },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    marginBottom: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: Typography.fontSize.sm,
    color: Colors.gray900,
  },

  categoryScroll: { marginBottom: 14 },
  categoryScrollContent: { gap: 8 },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  catChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  catChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.gray600,
  },
  catChipTextActive: {
    color: Colors.white,
    fontWeight: '700',
  },

  listHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  listSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.gray900,
    letterSpacing: -0.2,
  },
  listCountText: {
    fontSize: 11,
    color: Colors.gray500,
    fontWeight: '500',
  },

  loadingTxt: { marginTop: 10, fontSize: Typography.fontSize.sm, color: Colors.gray500 },
  emptyStateBox: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    paddingVertical: 48,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    marginTop: 6,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: Colors.gray900, marginBottom: 4 },
  emptySub: {
    fontSize: 12,
    color: Colors.gray500,
    textAlign: 'center',
    maxWidth: 260,
    lineHeight: 18,
  },
  emptyBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: Radius.md,
    marginTop: 14,
  },
  emptyBtnTxt: { color: '#fff', fontSize: Typography.fontSize.sm, fontWeight: '700' },

  card: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoCircle: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#EAF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  logoImg: { width: '100%', height: '100%' },
  logoInitials: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.primary,
  },
  badgeLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  codeBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  codeBadgeTxt: { fontSize: 10, fontWeight: '700', color: Colors.gray600 },
  typeBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  typeBadgeTxt: { fontSize: 10, fontWeight: '700', color: Colors.primary },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.gray900 },
  cardSub: { fontSize: 12, color: Colors.gray500, marginTop: 2 },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  metaPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaTxt: { fontSize: 12, color: Colors.gray600, fontWeight: '500' },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  footerMetrics: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metricChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  metricTxt: { fontSize: 11, fontWeight: '700', color: Colors.primary },
  actionIcons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  paginationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
  },
  pageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  pageBtnDisabled: { opacity: 0.5 },
  pageBtnTxt: { fontSize: 12, fontWeight: '700', color: Colors.primary },
  pageIndicator: { fontSize: 12, fontWeight: '600', color: Colors.gray600 },

  // Bottom-Sheet Modals matching Expenses & Employees
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: Colors.gray900 },
  modalSub: { fontSize: 12, color: Colors.gray500, marginTop: 2 },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.gray100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#F9FAFB',
  },
  exportIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportOptionTxt: { flex: 1, fontSize: 14, fontWeight: '600', color: Colors.gray900 },

  // Projects Drawer Cards
  drawerProjCard: {
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  drawerProjTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  drawerProjName: { fontSize: 14, fontWeight: '700', color: Colors.gray900 },
  drawerProjSub: { fontSize: 11, color: Colors.gray500, marginTop: 1 },
  drawerStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  drawerStatusTxt: { fontSize: 10, fontWeight: '800' },
  drawerProjMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E4E4E7',
  },
  drawerOverviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    marginBottom: Platform.OS === 'ios' ? 32 : 20,
  },
  drawerOverviewTxt: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },

  statusOptionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
    borderWidth: 1.5,
    borderColor: '#E4E4E7',
  },
  statusOptionRowActive: { borderColor: Colors.primary, backgroundColor: '#EFF6FF' },
  statusOptionTxt: { fontSize: 13, fontWeight: '700', color: Colors.gray900 },

  deleteWarnBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 12,
  },
  deleteWarnTxt: { flex: 1, fontSize: 13, color: '#991B1B', lineHeight: 19 },
  deleteActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
    marginBottom: Platform.OS === 'ios' ? 32 : 20,
  },
  deleteCancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E4E4E7',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.white,
  },
  deleteCancelTxt: { fontSize: 14, fontWeight: '700', color: Colors.gray600 },
  deleteConfirmBtn: {
    flex: 2,
    height: 48,
    flexDirection: 'row',
    gap: 6,
    borderRadius: 12,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteConfirmTxt: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
});
