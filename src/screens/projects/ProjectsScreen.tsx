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
  Share,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, Radius, Shadow, IconBox } from '../../design-system/tokens';
import { AppTopHeader } from '../../design-system/components/AppTopHeader';
import { KpiStatCard } from '../../design-system/components/KpiStatCard';
import { useAuth } from '../../context/AuthContext';
import {
  Project,
  fetchProjectsApi,
  updateProjectStatusApi,
  deleteProjectApi,
  exportProjectsApi,
} from '../../services/projectService';

const { width: SCREEN_W } = Dimensions.get('window');
const CARD_W = (SCREEN_W - 16 * 2 - 10) / 2;

const PROJECT_STATUS_OPTIONS = [
  { key: 'All', label: 'All' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'completed', label: 'Completed' },
  { key: 'pending', label: 'Pending' },
  { key: 'on_hold', label: 'On Hold' },
] as const;

const PRIORITY_OPTIONS = ['All', 'High', 'Medium', 'Low'] as const;

const PROJECT_TYPE_OPTIONS = [
  'All',
  'Web Application',
  'Mobile App',
  'Website Development',
  'Design',
  'Digital Marketing',
  'SEO',
  'AMC',
] as const;

const formatINR = (num?: number) => {
  const n = Number(num || 0);
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
};

const getStatusBadge = (status?: string) => {
  const st = (status || 'pending').toLowerCase();
  if (st === 'completed') {
    return { label: 'COMPLETED', bg: '#D1FAE5', border: '#A7F3D0', text: '#059669' };
  }
  if (st === 'in_progress' || st === 'active') {
    return { label: 'IN PROGRESS', bg: '#EFF6FF', border: '#BFDBFE', text: Colors.primary };
  }
  if (st === 'on_hold') {
    return { label: 'ON HOLD', bg: '#FEE2E2', border: '#FECACA', text: '#DC2626' };
  }
  return { label: 'PENDING', bg: '#FEF3C7', border: '#FDE68A', text: '#D97706' };
};

const getPriorityBadge = (priority?: string) => {
  const p = (priority || 'Medium').toLowerCase();
  if (p === 'high') return { bg: '#FEE2E2', border: '#FECACA', text: '#DC2626' };
  if (p === 'low') return { bg: '#E6FAEE', border: '#A7F3D0', text: '#059669' };
  return { bg: '#FEF3C7', border: '#FDE68A', text: '#D97706' };
};

const formatDateShort = (iso?: string) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
};

export default function ProjectsScreen() {
  const router = useRouter();
  const { user, hasPermission } = useAuth();

  const canView = hasPermission('project.view');
  const canCreate = hasPermission('project.create');
  const canEdit = hasPermission('project.edit');
  const canDelete = hasPermission('project.delete');
  const canExport = hasPermission('project.export');
  const canViewValue = hasPermission('project.value');

  // List state
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalProjects, setTotalProjects] = useState(0);
  const limit = 10;

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [priorityFilter, setPriorityFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [showFilterModal, setShowFilterModal] = useState(false);

  // Modals / Bottom Sheets
  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [statusTarget, setStatusTarget] = useState<Project | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadProjects = useCallback(
    async (pageNum = page, isPull = false) => {
      if (!canView) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (!isPull) setLoading(true);
      try {
        const res = await fetchProjectsApi(pageNum, limit, {
          search: searchQuery.trim(),
          status: statusFilter,
          priority: priorityFilter,
          projectType: typeFilter,
        });
        setProjects(res.items || []);
        setTotalProjects(res.total ?? (res.items?.length || 0));
      } catch (err: any) {
        console.warn('Failed to fetch projects:', err?.message);
        setProjects([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, searchQuery, statusFilter, priorityFilter, typeFilter, canView]
  );

  useFocusEffect(
    useCallback(() => {
      loadProjects(page, false);
    }, [page, loadProjects])
  );

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      loadProjects(1, false);
    }, 350);
    return () => clearTimeout(t);
  }, [searchQuery, statusFilter, priorityFilter, typeFilter]);

  const onRefresh = () => {
    setRefreshing(true);
    loadProjects(page, true);
  };

  // KPI metrics matching other modules
  const inProgressCount = useMemo(
    () => projects.filter((p) => (p.status || '').toLowerCase() === 'in_progress').length,
    [projects]
  );
  const completedCount = useMemo(
    () => projects.filter((p) => (p.status || '').toLowerCase() === 'completed').length,
    [projects]
  );
  const pendingOrHoldCount = useMemo(
    () =>
      projects.filter((p) => {
        const s = (p.status || '').toLowerCase();
        return s === 'pending' || s === 'on_hold';
      }).length,
    [projects]
  );
  const totalAgreedValue = useMemo(
    () =>
      projects.reduce(
        (sum, p) => sum + Number(p.paymentDetails?.totalAgreedAmount ?? p.projectValue ?? 0),
        0
      ),
    [projects]
  );

  const statsCards = [
    {
      label: 'Total Projects',
      value: totalProjects,
      icon: 'briefcase-outline',
      color: '#428DFF',
      bgColor: '#EAF2FF',
      filter: 'All',
    },
    {
      label: 'In Progress',
      value: inProgressCount,
      icon: 'sync-outline',
      color: '#6366F1',
      bgColor: '#EEF2FF',
      filter: 'in_progress',
    },
    {
      label: 'Completed',
      value: completedCount,
      icon: 'checkmark-circle-outline',
      color: '#10B981',
      bgColor: '#E6FAEE',
      filter: 'completed',
    },
    canViewValue
      ? {
        label: 'Total Value',
        value: formatINR(totalAgreedValue),
        icon: 'cash-outline',
        color: '#FFA05D',
        bgColor: '#FFF5E6',
        filter: 'All',
      }
      : {
        label: 'Pending / Hold',
        value: pendingOrHoldCount,
        icon: 'pause-circle-outline',
        color: '#FFA05D',
        bgColor: '#FFF5E6',
        filter: 'pending',
      },
  ];

  // Handlers
  const handleStatusChange = async (
    nextStatus: 'in_progress' | 'completed' | 'pending' | 'on_hold'
  ) => {
    if (!statusTarget) return;
    setStatusUpdating(true);
    try {
      await updateProjectStatusApi(statusTarget._id, nextStatus);
      setStatusTarget(null);
      loadProjects(page, true);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to update project status.');
    } finally {
      setStatusUpdating(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteProjectApi(deleteTarget._id);
      const nextPage = projects.length === 1 && page > 1 ? page - 1 : page;
      if (nextPage !== page) setPage(nextPage);
      setDeleteTarget(null);
      await loadProjects(nextPage, true);
      Alert.alert('Deleted', 'Project deleted successfully.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to delete project.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async (format: 'csv' | 'xlsx') => {
    setExporting(true);
    try {
      const { blob, text, filename } = await exportProjectsApi(format, {
        search: searchQuery.trim(),
        status: statusFilter,
        priority: priorityFilter,
        projectType: typeFilter,
      });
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
          `Projects exported (${filename}). On mobile, use CSV to share or save directly.`
        );
      }
    } catch (err: any) {
      Alert.alert('Export Error', err?.message || 'Failed to export projects.');
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalProjects / limit));
  const activeFilterCount = (priorityFilter !== 'All' ? 1 : 0) + (typeFilter !== 'All' ? 1 : 0);

  return (
    <View style={s.root}>
      <AppTopHeader user={user} showBack={false} />

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />
        }
      >
        <View style={s.pageTitleRow}>
          <Text style={s.pageTitle}>Projects</Text>
          <Text style={s.pageSubtitle}>Track deliverables, status & project values</Text>
        </View>

        {/* 2x2 KPI Stats Grid */}
        <View style={s.statsGrid}>
          {statsCards.map((item, i) => {
            const isSelected = statusFilter === item.filter && item.filter !== 'All';
            return (
              <KpiStatCard
                key={i}
                label={item.label}
                value={item.value}
                icon={item.icon as any}
                color={item.color}
                bgColor={item.bgColor}
                width={CARD_W}
                selected={isSelected}
                onPress={() => {
                  if (item.filter === 'All') {
                    setStatusFilter('All');
                  } else {
                    setStatusFilter(isSelected ? 'All' : item.filter);
                  }
                }}
              />
            );
          })}
        </View>

        {/* White Management Toolbar Card (matching reference) */}
        <View style={[s.toolbarCard, Shadow.sm]}>
          <View style={s.searchRow}>
            <View style={s.searchBox}>
              <Ionicons name="search-outline" size={18} color="#94A3B8" />
              <TextInput
                style={s.searchInput}
                placeholder="Search projects..."
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
                returnKeyType="search"
                onSubmitEditing={() => loadProjects(1, false)}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={18} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              style={[s.filterBtn, activeFilterCount > 0 && s.filterBtnActive]}
              onPress={() => setShowFilterModal(true)}
              activeOpacity={0.8}
            >
              <Ionicons
                name="options-outline"
                size={18}
                color={activeFilterCount > 0 ? Colors.white : Colors.gray700}
              />
              {activeFilterCount > 0 && (
                <View style={s.filterBadgeDot}>
                  <Text style={s.filterBadgeDotTxt}>{activeFilterCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* Status Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.categoryScroll}
            contentContainerStyle={s.categoryScrollContent}
          >
            {PROJECT_STATUS_OPTIONS.map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[s.catChip, active && s.catChipActive]}
                  onPress={() => setStatusFilter(tab.key)}
                  activeOpacity={0.8}
                >
                  <Text style={[s.catChipText, active && s.catChipTextActive]}>{tab.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {(canExport || canCreate) && (
            <View style={s.toolbarActionsRow}>
              {canExport ? (
                <View style={s.exportPair}>
                  <TouchableOpacity
                    style={s.exportMiniBtn}
                    onPress={() => handleExport('csv')}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="download-outline" size={14} color={Colors.gray700} />
                    <Text style={s.exportMiniTxt}>CSV</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={s.exportMiniBtn}
                    onPress={() => handleExport('xlsx')}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="download-outline" size={14} color={Colors.gray700} />
                    <Text style={s.exportMiniTxt}>EXCEL</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View />
              )}

              {canCreate && (
                <TouchableOpacity
                  style={s.addProjectBtn}
                  onPress={() =>
                    router.push({ pathname: '/(tabs)/projects-form', params: { id: '', projectData: '' } } as any)
                  }
                  activeOpacity={0.85}
                >
                  <Ionicons name="add" size={16} color={Colors.white} />
                  <Text style={s.addProjectBtnTxt}>Add Project</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* List Header */}
        <View style={s.listHeaderRow}>
          <Text style={s.listSectionTitle}>
            {statusFilter === 'All'
              ? 'All Projects'
              : PROJECT_STATUS_OPTIONS.find((o) => o.key === statusFilter)?.label || 'Projects'}
          </Text>
          <Text style={s.listCountText}>
            Showing {projects.length} of {totalProjects}
          </Text>
        </View>

        {loading ? (
          <View style={s.emptyStateBox}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={s.loadingTxt}>Loading projects...</Text>
          </View>
        ) : projects.length === 0 ? (
          <View style={s.emptyStateBox}>
            <View style={s.emptyIconCircle}>
              <Ionicons name="folder-open-outline" size={32} color="#94A3B8" />
            </View>
            <Text style={s.emptyTitle}>No Projects Found</Text>
            <Text style={s.emptySub}>
              {searchQuery || statusFilter !== 'All' || activeFilterCount > 0
                ? 'Try clearing or adjusting your search and filter criteria.'
                : 'Create your first project to assign developers, tasks, and milestones.'}
            </Text>
            {canCreate && (
              <TouchableOpacity
                style={s.emptyBtn}
                onPress={() =>
                  router.push({ pathname: '/(tabs)/projects-form', params: { id: '', projectData: '' } } as any)
                }
              >
                <Ionicons name="add" size={18} color="#fff" />
                <Text style={s.emptyBtnTxt}>Create Project</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          projects.map((proj) => {
            const st = getStatusBadge(proj.status);
            const pr = getPriorityBadge(proj.priority);
            const clientName =
              typeof proj.company === 'object' && proj.company?.name
                ? proj.company.name
                : proj.client || 'Internal / Unassigned';
            const devs = Array.isArray(proj.developers) ? proj.developers : [];
            const agreed = Number(proj.paymentDetails?.totalAgreedAmount ?? proj.projectValue ?? 0);
            const paid = Number(proj.paymentDetails?.paidAmount ?? 0);
            const pct = agreed > 0 ? Math.min(100, Math.round((paid / agreed) * 100)) : 0;

            return (
              <TouchableOpacity
                key={proj._id}
                style={[s.card, Shadow.sm]}
                onPress={() =>
                  router.push({ pathname: '/(tabs)/project-detail', params: { id: proj._id } } as any)
                }
                activeOpacity={0.85}
              >
                {/* Top Row */}
                <View style={s.cardTopRow}>
                  <View style={s.projectIconBox}>
                    <Ionicons name="folder-open-outline" size={20} color={Colors.primary} />
                  </View>

                  <View style={{ flex: 1 }}>
                    <View style={s.badgeLine}>
                      {!!proj.projectType && (
                        <View style={s.typeBadge}>
                          <Text style={s.typeBadgeTxt}>{proj.projectType}</Text>
                        </View>
                      )}
                      {!!proj.priority && (
                        <View
                          style={[
                            s.priorityBadge,
                            { backgroundColor: pr.bg, borderColor: pr.border },
                          ]}
                        >
                          <Text style={[s.priorityBadgeTxt, { color: pr.text }]}>
                            {proj.priority}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text style={s.cardTitle} numberOfLines={1}>
                      {proj.name}
                    </Text>
                    <Text style={s.cardSub} numberOfLines={1}>
                      {clientName}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={[s.statusPill, { backgroundColor: st.bg, borderColor: st.border }]}
                    disabled={!canEdit}
                    onPress={(e) => {
                      e?.stopPropagation?.();
                      setStatusTarget(proj);
                    }}
                  >
                    <Text style={[s.statusPillTxt, { color: st.text }]}>{st.label}</Text>
                    {canEdit && <Ionicons name="chevron-down" size={11} color={st.text} />}
                  </TouchableOpacity>
                </View>

                {/* Meta Row */}
                <View style={s.metaRow}>
                  {!!proj.technology && (
                    <View style={s.metaPill}>
                      <Ionicons name="code-slash-outline" size={12} color={Colors.gray500} />
                      <Text style={s.metaTxt} numberOfLines={1}>
                        {proj.technology}
                      </Text>
                    </View>
                  )}
                  {!!proj.deadlineDate && (
                    <View style={s.metaPill}>
                      <Ionicons name="calendar-outline" size={12} color={Colors.gray500} />
                      <Text style={s.metaTxt}>Due {formatDateShort(proj.deadlineDate)}</Text>
                    </View>
                  )}
                  <View style={s.metaPill}>
                    <Ionicons name="people-outline" size={12} color={Colors.gray500} />
                    <Text style={s.metaTxt}>{devs.length} Dev{devs.length === 1 ? '' : 's'}</Text>
                  </View>
                </View>

                {/* Financials Strip if user has project.value */}
                {canViewValue && agreed > 0 && (
                  <View style={s.paymentStrip}>
                    <View style={s.paymentLabelRow}>
                      <Text style={s.paymentLabel}>Value: {formatINR(agreed)}</Text>
                      <Text style={[s.paymentLabel, { color: '#059669', fontWeight: '700' }]}>
                        Paid: {formatINR(paid)} ({pct}%)
                      </Text>
                    </View>
                    <View style={s.progressTrack}>
                      <View style={[s.progressFill, { width: `${pct}%` }]} />
                    </View>
                  </View>
                )}

                {/* Card Footer Actions */}
                <View style={s.cardFooter}>
                  <View style={s.footerLeft}>
                    {devs.slice(0, 3).map((d: any, idx: number) => (
                      <View key={d._id || idx} style={[s.devAvatar, idx > 0 && { marginLeft: -8 }]}>
                        <Text style={s.devAvatarTxt}>
                          {(d.name || 'U')
                            .split(' ')
                            .map((w: string) => w[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()}
                        </Text>
                      </View>
                    ))}
                    {devs.length > 3 && (
                      <View style={[s.devAvatar, { marginLeft: -8, backgroundColor: '#F1F5F9' }]}>
                        <Text style={[s.devAvatarTxt, { color: Colors.gray600 }]}>
                          +{devs.length - 3}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={s.actionIcons}>
                    {canEdit && (
                      <TouchableOpacity
                        style={s.iconActionBtn}
                        onPress={(e) => {
                          e?.stopPropagation?.();
                          router.push({
                            pathname: '/(tabs)/projects-form',
                            params: { id: proj._id, projectData: JSON.stringify(proj) },
                          } as any);
                        }}
                      >
                        <Ionicons name="pencil-outline" size={16} color="#2563EB" />
                      </TouchableOpacity>
                    )}
                    {canDelete && (
                      <TouchableOpacity
                        style={[s.iconActionBtn, { backgroundColor: '#FEF2F2' }]}
                        onPress={(e) => {
                          e?.stopPropagation?.();
                          setDeleteTarget(proj);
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
        {totalProjects > limit && (
          <View style={s.paginationRow}>
            <TouchableOpacity
              style={[s.pageBtn, page <= 1 && s.pageBtnDisabled]}
              disabled={page <= 1}
              onPress={() => {
                const p = page - 1;
                setPage(p);
                loadProjects(p, false);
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
                loadProjects(p, false);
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

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Priority & Type Filter Bottom Sheet */}
      <Modal
        visible={showFilterModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFilterModal(false)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View>
                <Text style={s.modalTitle}>Filter Projects</Text>
                <Text style={s.modalSub}>Filter by priority and project category</Text>
              </View>
              <TouchableOpacity onPress={() => setShowFilterModal(false)} style={s.modalClose}>
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            <Text style={s.fieldLabel}>PRIORITY</Text>
            <View style={s.chipWrap}>
              {PRIORITY_OPTIONS.map((p) => {
                const active = priorityFilter === p;
                return (
                  <TouchableOpacity
                    key={p}
                    style={[s.catChip, active && s.catChipActive]}
                    onPress={() => setPriorityFilter(p)}
                  >
                    <Text style={[s.catChipText, active && s.catChipTextActive]}>{p}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[s.fieldLabel, { marginTop: 14 }]}>PROJECT TYPE</Text>
            <View style={s.chipWrap}>
              {PROJECT_TYPE_OPTIONS.map((pt) => {
                const active = typeFilter === pt;
                return (
                  <TouchableOpacity
                    key={pt}
                    style={[s.catChip, active && s.catChipActive]}
                    onPress={() => setTypeFilter(pt)}
                  >
                    <Text style={[s.catChipText, active && s.catChipTextActive]}>{pt}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={s.modalActions}>
              <TouchableOpacity
                style={s.modalCancelBtn}
                onPress={() => {
                  setPriorityFilter('All');
                  setTypeFilter('All');
                  setShowFilterModal(false);
                }}
              >
                <Text style={s.modalCancelTxt}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={s.modalSubmitBtn}
                onPress={() => setShowFilterModal(false)}
              >
                <Text style={s.modalSubmitTxt}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Export Bottom Sheet */}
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
                <Text style={s.modalTitle}>Export Projects</Text>
                <Text style={s.modalSub}>Download filtered project records</Text>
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

      {/* Inline Project Status Update Sheet */}
      <Modal
        visible={Boolean(statusTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => setStatusTarget(null)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.modalTitle}>Update Project Status</Text>
                <Text style={s.modalSub} numberOfLines={1}>
                  {statusTarget?.name}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setStatusTarget(null)} style={s.modalClose}>
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>
            <View style={{ gap: 8, marginBottom: 24 }}>
              {(['in_progress', 'completed', 'pending', 'on_hold'] as const).map((stKey) => {
                const active = statusTarget?.status === stKey;
                return (
                  <TouchableOpacity
                    key={stKey}
                    style={[s.statusOptionRow, active && s.statusOptionRowActive]}
                    disabled={statusUpdating}
                    onPress={() => handleStatusChange(stKey)}
                  >
                    <Text style={[s.statusOptionTxt, active && { color: Colors.primary }]}>
                      {stKey.replace(/_/g, ' ').toUpperCase()}
                    </Text>
                    {active && <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Project Confirmation Sheet */}
      <Modal
        visible={Boolean(deleteTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => !deleting && setDeleteTarget(null)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[s.modalTitle, { color: '#DC2626' }]}>Delete Project</Text>
                <Text style={s.modalSub}>This action cannot be undone.</Text>
              </View>
              <TouchableOpacity
                onPress={() => setDeleteTarget(null)}
                style={s.modalClose}
                disabled={deleting}
              >
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            <View style={s.deleteWarnBox}>
              <Ionicons name="warning-outline" size={20} color="#DC2626" />
              <Text style={s.deleteWarnTxt}>
                Are you sure you want to delete{' '}
                <Text style={{ fontWeight: '700' }}>{deleteTarget?.name}</Text>?
              </Text>
            </View>

            <View style={s.modalActions}>
              <TouchableOpacity
                style={s.modalCancelBtn}
                onPress={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                <Text style={s.modalCancelTxt}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.deleteConfirmBtn, deleting && { opacity: 0.7 }]}
                onPress={confirmDelete}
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
  root: { flex: 1, backgroundColor: Colors.background },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 10 },
  pageTitleRow: { marginBottom: 12 },
  pageTitle: { fontSize: 22, fontWeight: '800', color: Colors.gray900, letterSpacing: -0.3 },
  pageSubtitle: { fontSize: 12.5, color: Colors.gray500, marginTop: 2 },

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
    borderColor: '#ECEBF5',
  },
  statCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: '#F3EEFF',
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
    color: Colors.gray500,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.gray900,
    letterSpacing: -0.3,
  },

  toolbarCard: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: '#ECEBF5',
    marginBottom: 14,
  },
  searchRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    borderWidth: 1,
    borderColor: '#ECEBF5',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: Typography.fontSize.sm, color: Colors.gray900 },
  filterBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#ECEBF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtnActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  filterBadgeDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  filterBadgeDotTxt: { fontSize: 9, fontWeight: '800', color: '#FFFFFF' },

  categoryScroll: { marginBottom: 10 },
  categoryScrollContent: { gap: 8 },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#ECEBF5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  catChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  catChipText: { fontSize: 11, fontWeight: '600', color: Colors.gray600 },
  catChipTextActive: { color: Colors.white, fontWeight: '700' },

  toolbarActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 4,
  },
  exportPair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  exportMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ECEBF5',
    backgroundColor: Colors.white,
  },
  exportMiniTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.gray700,
  },
  addProjectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: Colors.primary,
  },
  addProjectBtnTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.white,
  },

  listHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  listSectionTitle: { fontSize: 14, fontWeight: '700', color: Colors.gray900, letterSpacing: -0.2 },
  listCountText: { fontSize: 11, color: Colors.gray500, fontWeight: '500' },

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
  cardTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  projectIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#EAF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  badgeLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginBottom: 4 },
  typeBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  typeBadgeTxt: { fontSize: 10, fontWeight: '700', color: Colors.gray600 },
  priorityBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  priorityBadgeTxt: { fontSize: 9, fontWeight: '800' },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.gray900 },
  cardSub: { fontSize: 12, color: Colors.gray500, marginTop: 1 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  statusPillTxt: { fontSize: 9, fontWeight: '800' },

  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  metaPill: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '65%' },
  metaTxt: { fontSize: 12, color: Colors.gray600, fontWeight: '500' },

  paymentStrip: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 9,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  paymentLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  paymentLabel: { fontSize: 11, color: Colors.gray600, fontWeight: '600' },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E4E4E7',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: '#10B981', borderRadius: 3 },

  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  footerLeft: { flexDirection: 'row', alignItems: 'center' },
  devAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EAF2FF',
    borderWidth: 2,
    borderColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  devAvatarTxt: { fontSize: 10, fontWeight: '700', color: Colors.primary },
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

  // Bottom Sheets
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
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
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.gray600,
    marginBottom: 8,
    letterSpacing: 0.2,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
    marginBottom: Platform.OS === 'ios' ? 32 : 20,
  },
  modalCancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E4E4E7',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.white,
  },
  modalCancelTxt: { fontSize: 14, fontWeight: '700', color: Colors.gray600 },
  modalSubmitBtn: {
    flex: 2,
    height: 48,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSubmitTxt: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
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
