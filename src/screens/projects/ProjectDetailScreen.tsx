import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
  StatusBar,
  RefreshControl,
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
  Dimensions,
  Linking,
} from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, Radius, Shadow, IconBox } from '../../design-system/tokens';
import { AppTopHeader } from '../../design-system/components/AppTopHeader';
import { KpiStatCard } from '../../design-system/components/KpiStatCard';
import { useAuth } from '../../context/AuthContext';
import {
  Project,
  ProjectTask,
  fetchProjectsApi,
  fetchProjectTasksApi,
  updateProjectStatusApi,
  recordProjectPaymentApi,
  resolveProjectMediaUrl,
} from '../../services/projectService';

const { width: SCREEN_W } = Dimensions.get('window');
const CARD_W = (SCREEN_W - 16 * 2 - 10) / 2;

const PROJECT_STATUSES: Array<'in_progress' | 'completed' | 'pending' | 'on_hold'> = [
  'in_progress',
  'completed',
  'pending',
  'on_hold',
];

const formatINR = (num?: number) => {
  const n = Number(num || 0);
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)}L`;
  return `₹${n.toLocaleString('en-IN')}`;
};

const formatDateShort = (iso?: string) => {
  if (!iso) return 'N/A';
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

const formatDuration = (secs?: number) => {
  const s = Number(secs || 0);
  if (!s) return '0h';
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
};

export default function ProjectDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, hasPermission } = useAuth();

  const canEdit = hasPermission('project.edit');
  const canViewValue = hasPermission('project.value');
  const canViewDocs = hasPermission('project.documents');
  const canViewDetails = hasPermission('project.details');
  const canViewTasks = hasPermission('task.view');

  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [tasksTotal, setTasksTotal] = useState(0);
  const [tasksPage, setTasksPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeTab, setActiveTab] = useState<'overview' | 'tasks' | 'payments' | 'docs'>('overview');

  // Status Bottom Sheet
  const [statusModalVisible, setStatusModalVisible] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Payment Bottom Sheet
  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [payAgreed, setPayAgreed] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [paySaving, setPaySaving] = useState(false);

  useEffect(() => {
    setProject(null);
    setTasks([]);
    setTasksTotal(0);
    setTasksPage(1);
    setActiveTab('overview');
  }, [id]);

  const loadAll = useCallback(
    async (isPull = false) => {
      if (!id) return;
      if (!isPull) setLoading(true);
      try {
        const [projRes, taskRes] = await Promise.all([
          fetchProjectsApi(1, 1, { _id: id }),
          canViewTasks ? fetchProjectTasksApi(id, tasksPage, 10).catch(() => null) : null,
        ]);
        setProject(projRes.items?.[0] || null);
        if (taskRes) {
          setTasks(taskRes.items || []);
          setTasksTotal(taskRes.total ?? (taskRes.items?.length || 0));
        }
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Failed to load project details.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id, tasksPage, canViewTasks]
  );

  useFocusEffect(
    useCallback(() => {
      loadAll(false);
    }, [loadAll])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadAll(true);
  };

  const handleStatusChange = async (
    nextStatus: 'in_progress' | 'completed' | 'pending' | 'on_hold'
  ) => {
    if (!project) return;
    setStatusUpdating(true);
    try {
      await updateProjectStatusApi(project._id, nextStatus);
      setStatusModalVisible(false);
      loadAll(true);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to update project status.');
    } finally {
      setStatusUpdating(false);
    }
  };

  const openPaymentModal = () => {
    if (!project) return;
    setPayAgreed(
      String(project.paymentDetails?.totalAgreedAmount ?? project.projectValue ?? '')
    );
    setPayAmount('');
    setPayMode('Bank Transfer');
    setPayRef('');
    setPayNotes('');
    setPaymentModalVisible(true);
  };

  const handleSavePayment = async () => {
    if (!project) return;
    const amt = parseFloat(payAmount || '0');
    const agreed = payAgreed.trim() ? parseFloat(payAgreed.trim()) : undefined;
    if (isNaN(amt) || amt < 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid payment amount.');
      return;
    }
    setPaySaving(true);
    try {
      const res = await recordProjectPaymentApi(project._id, {
        totalAgreedAmount: agreed,
        amount: amt,
        paymentMode: payMode,
        referenceNo: payRef.trim(),
        notes: payNotes.trim(),
      });
      setPaymentModalVisible(false);
      loadAll(true);
      Alert.alert('Payment Recorded', res.message || 'Payment recorded successfully.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to record payment.');
    } finally {
      setPaySaving(false);
    }
  };

  const clientObj = typeof project?.company === 'object' ? project.company : null;
  const clientName = clientObj?.name || project?.client || 'Client Project';
  const devs = Array.isArray(project?.developers) ? project.developers : [];
  const docs = Array.isArray(project?.documents) ? project.documents : [];
  const receipts = Array.isArray(project?.paymentDetails?.receipts)
    ? project.paymentDetails!.receipts!
    : [];
  const totalAgreed = Number(
    project?.paymentDetails?.totalAgreedAmount ?? project?.projectValue ?? 0
  );
  const totalPaid = Number(project?.paymentDetails?.paidAmount ?? 0);
  const balance = Number(
    project?.paymentDetails?.balanceAmount ?? Math.max(0, totalAgreed - totalPaid)
  );
  const paidPct =
    totalAgreed > 0 ? Math.min(100, Math.round((totalPaid / totalAgreed) * 100)) : 0;

  const availableTabs: Array<{ key: 'overview' | 'tasks' | 'payments' | 'docs'; label: string }> = [
    { key: 'overview', label: 'Overview' },
    ...(canViewTasks ? [{ key: 'tasks' as const, label: `Tasks (${tasksTotal})` }] : []),
    ...(canViewValue ? [{ key: 'payments' as const, label: 'Payments' }] : []),
    ...(canViewDocs ? [{ key: 'docs' as const, label: `Docs (${docs.length})` }] : []),
  ];

  const tasksTotalPages = Math.max(1, Math.ceil(tasksTotal / 10));

  return (
    <View style={s.root}>
      <AppTopHeader
        user={user}
        showBack
        onBack={() => router.replace('/(tabs)/projects' as any)}
      />

      <View style={s.pageTitleHeader}>
        <Text style={s.headerTitle} numberOfLines={1}>
          Project Details
        </Text>
        {canEdit && project && (
          <TouchableOpacity
            style={s.headerAddBtn}
            onPress={() =>
              router.push({
                pathname: '/(tabs)/projects-form',
                params: { id: project._id, projectData: JSON.stringify(project) },
              } as any)
            }
            activeOpacity={0.85}
          >
            <Ionicons name="pencil-outline" size={14} color={Colors.primary} />
            <Text style={s.headerAddBtnTxt}>Edit</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={s.centered}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={s.loadingTxt}>Loading project details...</Text>
        </View>
      ) : (
        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />
          }
        >
          {/* Identity Hero Card */}
          <View style={[s.heroCard, Shadow.sm]}>
            <View style={s.heroTopRow}>
              <View style={s.heroIconBox}>
                <Ionicons name="folder-open-outline" size={24} color={Colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={s.badgeLine}>
                  {!!project?.projectType && (
                    <View style={s.codeBadge}>
                      <Text style={s.codeBadgeTxt}>{project.projectType}</Text>
                    </View>
                  )}
                  {!!project?.priority && (
                    <View style={s.typeBadge}>
                      <Text style={s.typeBadgeTxt}>{project.priority}</Text>
                    </View>
                  )}
                </View>
                <Text style={s.heroName} numberOfLines={2}>
                  {project?.name || 'Project'}
                </Text>
                <Text style={s.heroMeta} numberOfLines={1}>
                  {clientName}
                </Text>
              </View>
              <TouchableOpacity
                style={s.statusPill}
                disabled={!canEdit}
                onPress={() => setStatusModalVisible(true)}
              >
                <Text style={s.statusPillTxt}>
                  {(project?.status || 'pending').replace(/_/g, ' ').toUpperCase()}
                </Text>
                {canEdit && <Ionicons name="chevron-down" size={11} color={Colors.primary} />}
              </TouchableOpacity>
            </View>
          </View>

          {/* 2x2 KPI Stats Grid matching other modules */}
          <View style={s.statsGrid}>
            {[
              canViewValue
                ? {
                  label: 'Agreed Value',
                  value: formatINR(totalAgreed),
                  icon: 'cash-outline',
                  color: '#428DFF',
                  bgColor: '#EAF2FF',
                }
                : {
                  label: 'Priority',
                  value: project?.priority || 'Medium',
                  icon: 'flag-outline',
                  color: '#428DFF',
                  bgColor: '#EAF2FF',
                },
              canViewValue
                ? {
                  label: 'Total Paid',
                  value: formatINR(totalPaid),
                  icon: 'checkmark-circle-outline',
                  color: '#10B981',
                  bgColor: '#E6FAEE',
                }
                : {
                  label: 'Time Logged',
                  value: formatDuration(project?.timeSpentSeconds),
                  icon: 'time-outline',
                  color: '#10B981',
                  bgColor: '#E6FAEE',
                },
              {
                label: 'Team Size',
                value: devs.length,
                icon: 'people-outline',
                color: '#6366F1',
                bgColor: '#EEF2FF',
              },
              {
                label: 'Total Tasks',
                value: tasksTotal,
                icon: 'list-outline',
                color: '#FFA05D',
                bgColor: '#FFF5E6',
              },
            ].map((item, i) => (
              <KpiStatCard
                key={i}
                label={item.label}
                value={item.value}
                icon={item.icon as any}
                color={item.color}
                bgColor={item.bgColor}
                width={CARD_W}
              />
            ))}
          </View>

          {/* Segmented Tabs */}
          {availableTabs.length > 1 && (
            <View style={s.adminTabRow}>
              {availableTabs.map((t) => {
                const active = activeTab === t.key;
                return (
                  <TouchableOpacity
                    key={t.key}
                    style={[s.adminTabBtn, active && s.adminTabBtnActive]}
                    onPress={() => setActiveTab(t.key)}
                    activeOpacity={0.8}
                  >
                    <Text style={[s.adminTabTxt, active && s.adminTabTxtActive]} numberOfLines={1}>
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* TAB: OVERVIEW */}
          {activeTab === 'overview' && (
            <>
              {(canViewDetails || !!project?.details) && (
                <View style={[s.sectionCard, Shadow.sm]}>
                  <View style={s.cardHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={[s.miniIconBox, { backgroundColor: '#EAF2FF' }]}>
                        <Ionicons name="information-circle-outline" size={16} color={Colors.primary} />
                      </View>
                      <Text style={s.cardHeading}>Project Summary</Text>
                    </View>
                  </View>
                  {!!project?.details && <Text style={s.detailsTxt}>{project.details}</Text>}

                  {[
                    { icon: 'code-slash-outline', label: 'Technology', val: project?.technology },
                    { icon: 'calendar-outline', label: 'Start Date', val: formatDateShort(project?.startDate) },
                    { icon: 'flag-outline', label: 'Deadline', val: formatDateShort(project?.deadlineDate) },
                    {
                      icon: 'hourglass-outline',
                      label: 'Budgeted Hours',
                      val: project?.deadlineHours ? `${project.deadlineHours}h` : undefined,
                    },
                    {
                      icon: 'time-outline',
                      label: 'Logged Time',
                      val: formatDuration(project?.timeSpentSeconds),
                    },
                  ]
                    .filter((r) => !!r.val && r.val !== 'N/A')
                    .map((row) => (
                      <View key={row.label} style={s.infoRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Ionicons name={row.icon as any} size={14} color={Colors.gray400} />
                          <Text style={s.infoLabel}>{row.label}</Text>
                        </View>
                        <Text style={s.infoVal}>{row.val}</Text>
                      </View>
                    ))}
                </View>
              )}

              {clientObj && (
                <View style={[s.sectionCard, Shadow.sm]}>
                  <View style={s.cardHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={[s.miniIconBox, { backgroundColor: '#E6FAEE' }]}>
                        <Ionicons name="business-outline" size={16} color="#059669" />
                      </View>
                      <Text style={s.cardHeading}>Client Contact</Text>
                    </View>
                  </View>
                  <View style={s.infoRow}>
                    <Text style={s.infoLabel}>Client Name</Text>
                    <Text style={s.infoVal}>{clientObj.name}</Text>
                  </View>
                  {!!clientObj.email && (
                    <View style={s.infoRow}>
                      <Text style={s.infoLabel}>Email</Text>
                      <Text style={s.infoVal}>{clientObj.email}</Text>
                    </View>
                  )}
                  {!!clientObj.phone && (
                    <View style={[s.infoRow, { borderBottomWidth: 0 }]}>
                      <Text style={s.infoLabel}>Phone</Text>
                      <Text style={s.infoVal}>{clientObj.phone}</Text>
                    </View>
                  )}
                </View>
              )}

              <View style={[s.sectionCard, Shadow.sm]}>
                <View style={s.cardHeaderRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={[s.miniIconBox, { backgroundColor: '#EEF2FF' }]}>
                      <Ionicons name="people-outline" size={16} color="#4F46E5" />
                    </View>
                    <Text style={s.cardHeading}>Assigned Team ({devs.length})</Text>
                  </View>
                </View>
                {devs.length === 0 ? (
                  <Text style={s.metaSmall}>No developers assigned yet.</Text>
                ) : (
                  devs.map((d: any, idx: number) => (
                    <View
                      key={d._id || idx}
                      style={[
                        s.devRow,
                        idx === devs.length - 1 && { borderBottomWidth: 0, paddingBottom: 0 },
                      ]}
                    >
                      <View style={s.devAvatar}>
                        <Text style={s.devAvatarTxt}>
                          {(d.name || 'U')
                            .split(' ')
                            .map((w: string) => w[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.itemTitle}>{d.name || 'Developer'}</Text>
                        {!!d.email && <Text style={s.itemSub}>{d.email}</Text>}
                      </View>
                    </View>
                  ))
                )}
              </View>
            </>
          )}

          {/* TAB: TASKS */}
          {activeTab === 'tasks' && (
            <>
              <View style={s.listHeaderRow}>
                <Text style={s.listSectionTitle}>Project Tasks</Text>
                <Text style={s.listCountText}>{tasksTotal} tasks</Text>
              </View>
              {tasks.length === 0 ? (
                <View style={s.emptyStateBox}>
                  <View style={s.emptyIconCircle}>
                    <Ionicons name="list-outline" size={30} color="#94A3B8" />
                  </View>
                  <Text style={s.emptyTitle}>No Tasks Found</Text>
                  <Text style={s.emptySub}>Tasks created under this project will appear here.</Text>
                </View>
              ) : (
                <>
                  {tasks.map((task) => {
                    const assigneesText = Array.isArray(task.assignees)
                      ? task.assignees.map((a) => a.name).filter(Boolean).join(', ')
                      : '';
                    return (
                      <View key={task._id} style={[s.sectionCard, Shadow.sm]}>
                        <View style={s.cardHeaderRow}>
                          <Text style={[s.itemTitle, { flex: 1 }]} numberOfLines={2}>
                            {task.title}
                          </Text>
                          <View style={s.statusPill}>
                            <Text style={s.statusPillTxt}>
                              {(task.status || 'pending').replace(/_/g, ' ').toUpperCase()}
                            </Text>
                          </View>
                        </View>
                        <View style={s.metaRow}>
                          {!!task.priority && (
                            <Text style={s.metaSmall}>Priority: {task.priority}</Text>
                          )}
                          {!!task.dueDate && (
                            <Text style={s.metaSmall}>Due {formatDateShort(task.dueDate)}</Text>
                          )}
                        </View>
                        {!!assigneesText && (
                          <Text style={[s.metaSmall, { marginTop: 4 }]}>
                            Assignees: {assigneesText}
                          </Text>
                        )}
                      </View>
                    );
                  })}
                  {tasksTotal > 10 && (
                    <View style={s.paginationRow}>
                      <TouchableOpacity
                        style={[s.pageBtn, tasksPage <= 1 && s.pageBtnDisabled]}
                        disabled={tasksPage <= 1}
                        onPress={() => setTasksPage((p) => Math.max(1, p - 1))}
                      >
                        <Text style={s.pageBtnTxt}>Prev</Text>
                      </TouchableOpacity>
                      <Text style={s.pageIndicator}>
                        Page {tasksPage} of {tasksTotalPages}
                      </Text>
                      <TouchableOpacity
                        style={[s.pageBtn, tasksPage >= tasksTotalPages && s.pageBtnDisabled]}
                        disabled={tasksPage >= tasksTotalPages}
                        onPress={() => setTasksPage((p) => Math.min(tasksTotalPages, p + 1))}
                      >
                        <Text style={s.pageBtnTxt}>Next</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </>
              )}
            </>
          )}

          {/* TAB: PAYMENTS */}
          {activeTab === 'payments' && canViewValue && (
            <>
              <View style={[s.sectionCard, Shadow.sm]}>
                <View style={s.cardHeaderRow}>
                  <Text style={s.cardHeading}>Financial Summary</Text>
                  <View style={s.pctBadgePill}>
                    <Text style={s.pctBadge}>{paidPct}% Paid</Text>
                  </View>
                </View>

                <View style={s.progressTrack}>
                  <View style={[s.progressFill, { width: `${paidPct}%` }]} />
                </View>

                <View style={s.detailInfoGrid}>
                  <View style={s.detailInfoItem}>
                    <Text style={s.detailInfoLabel}>AGREED</Text>
                    <Text style={s.detailInfoValue}>{formatINR(totalAgreed)}</Text>
                  </View>
                  <View style={s.detailInfoItem}>
                    <Text style={s.detailInfoLabel}>PAID</Text>
                    <Text style={[s.detailInfoValue, { color: '#059669' }]}>
                      {formatINR(totalPaid)}
                    </Text>
                  </View>
                  <View style={s.detailInfoItem}>
                    <Text style={s.detailInfoLabel}>BALANCE</Text>
                    <Text style={[s.detailInfoValue, { color: '#DC2626' }]}>
                      {formatINR(balance)}
                    </Text>
                  </View>
                </View>

                {canEdit && (
                  <View style={s.cardActionsRow}>
                    <TouchableOpacity
                      style={[s.cardActionBtn, { backgroundColor: '#E3F7EB' }]}
                      onPress={openPaymentModal}
                    >
                      <Ionicons name="cash-outline" size={15} color="#059669" />
                      <Text style={[s.cardActionTxt, { color: '#059669' }]}>
                        Record Payment / Update Total
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              <View style={s.listHeaderRow}>
                <Text style={s.listSectionTitle}>Payment Receipts</Text>
                <Text style={s.listCountText}>{receipts.length} receipts</Text>
              </View>

              {receipts.length === 0 ? (
                <View style={s.emptyStateBox}>
                  <View style={s.emptyIconCircle}>
                    <Ionicons name="receipt-outline" size={30} color="#94A3B8" />
                  </View>
                  <Text style={s.emptyTitle}>No Receipts Yet</Text>
                  <Text style={s.emptySub}>Recorded project milestone payments appear here.</Text>
                </View>
              ) : (
                receipts.map((rcp, idx) => (
                  <View key={rcp.receiptNo || idx} style={[s.sectionCard, Shadow.sm]}>
                    <View style={s.cardHeaderRow}>
                      <Text style={s.itemTitle}>{rcp.receiptNo}</Text>
                      <Text style={[s.receiptAmt, { color: '#059669' }]}>
                        {formatINR(rcp.amount)}
                      </Text>
                    </View>
                    <View style={s.metaRow}>
                      <Text style={s.metaSmall}>
                        {rcp.paymentMode}
                        {rcp.referenceNo ? ` • ${rcp.referenceNo}` : ''}
                      </Text>
                      <Text style={s.metaSmall}>{formatDateShort(rcp.date)}</Text>
                    </View>
                    {!!rcp.notes && <Text style={[s.metaSmall, { marginTop: 4 }]}>{rcp.notes}</Text>}
                  </View>
                ))
              )}
            </>
          )}

          {/* TAB: DOCS */}
          {activeTab === 'docs' && canViewDocs && (
            <>
              <View style={s.listHeaderRow}>
                <Text style={s.listSectionTitle}>Attached Documents</Text>
                <Text style={s.listCountText}>{docs.length} files</Text>
              </View>
              {docs.length === 0 ? (
                <View style={s.emptyStateBox}>
                  <View style={s.emptyIconCircle}>
                    <Ionicons name="document-attach-outline" size={30} color="#94A3B8" />
                  </View>
                  <Text style={s.emptyTitle}>No Documents Uploaded</Text>
                  <Text style={s.emptySub}>Attach documents via Edit Project to view them here.</Text>
                </View>
              ) : (
                docs.map((doc, idx) => (
                  <TouchableOpacity
                    key={doc._id || idx}
                    style={[s.sectionCard, Shadow.sm]}
                    onPress={() => {
                      const url = resolveProjectMediaUrl(doc.url);
                      if (url) Linking.openURL(url);
                    }}
                    activeOpacity={0.8}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={[s.miniIconBox, { backgroundColor: '#EAF2FF', width: 38, height: 38 }]}>
                        <Ionicons name="document-text-outline" size={18} color={Colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.itemTitle} numberOfLines={1}>
                          {doc.name || 'Document'}
                        </Text>
                        {!!doc.uploadedAt && (
                          <Text style={s.itemSub}>Uploaded {formatDateShort(doc.uploadedAt)}</Text>
                        )}
                      </View>
                      <Ionicons name="open-outline" size={18} color={Colors.primary} />
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </>
          )}

          <View style={{ height: 110 }} />
        </ScrollView>
      )}

      {/* Status Bottom Sheet */}
      <Modal
        visible={statusModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setStatusModalVisible(false)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View>
                <Text style={s.modalTitle}>Update Project Status</Text>
                <Text style={s.modalSub}>{project?.name}</Text>
              </View>
              <TouchableOpacity onPress={() => setStatusModalVisible(false)} style={s.modalClose}>
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>
            <View style={{ gap: 8, marginBottom: 24 }}>
              {PROJECT_STATUSES.map((stKey) => {
                const active = project?.status === stKey;
                return (
                  <TouchableOpacity
                    key={stKey}
                    style={[s.optionRow, active && s.optionRowActive]}
                    disabled={statusUpdating}
                    onPress={() => handleStatusChange(stKey)}
                  >
                    <Text style={[s.optionTxt, active && { color: Colors.primary }]}>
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

      {/* Record Payment Bottom Sheet */}
      <Modal
        visible={paymentModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPaymentModalVisible(false)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.modalTitle}>Record Project Payment</Text>
                <Text style={s.modalSub} numberOfLines={1}>
                  {project?.name}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setPaymentModalVisible(false)} style={s.modalClose}>
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={s.fieldLabel}>Total Agreed Amount (₹)</Text>
              <TextInput
                style={s.textInput}
                keyboardType="numeric"
                value={payAgreed}
                onChangeText={setPayAgreed}
              />

              <Text style={s.fieldLabel}>Payment Received (₹)</Text>
              <TextInput
                style={s.textInput}
                keyboardType="numeric"
                placeholder="e.g. 50000"
                placeholderTextColor="#A4A4AD"
                value={payAmount}
                onChangeText={setPayAmount}
              />

              <Text style={s.fieldLabel}>Payment Mode</Text>
              <TextInput style={s.textInput} value={payMode} onChangeText={setPayMode} />

              <Text style={s.fieldLabel}>Reference / UTR No</Text>
              <TextInput
                style={s.textInput}
                placeholder="e.g. UTR99887766"
                placeholderTextColor="#A4A4AD"
                value={payRef}
                onChangeText={setPayRef}
              />

              <Text style={s.fieldLabel}>Notes</Text>
              <TextInput
                style={s.textInput}
                placeholder="Milestone payment notes"
                placeholderTextColor="#A4A4AD"
                value={payNotes}
                onChangeText={setPayNotes}
              />

              <View style={s.modalActions}>
                <TouchableOpacity
                  style={s.modalCancelBtn}
                  onPress={() => setPaymentModalVisible(false)}
                  disabled={paySaving}
                >
                  <Text style={s.modalCancelTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.modalSubmitBtn}
                  onPress={handleSavePayment}
                  disabled={paySaving}
                >
                  {paySaving ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={s.modalSubmitTxt}>Save Payment</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  pageTitleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing[4],
    paddingTop: 10,
    paddingBottom: 6,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.gray900,
    letterSpacing: -0.3,
    flex: 1,
    marginRight: 8,
  },
  headerAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F3EEFF',
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  headerAddBtnTxt: { fontSize: Typography.fontSize.xs, fontWeight: '700', color: Colors.primary },

  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingTxt: { marginTop: 10, fontSize: Typography.fontSize.sm, color: Colors.gray500 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 10 },

  heroCard: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#ECEBF5',
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIconBox: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#F3EEFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  badgeLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  codeBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  codeBadgeTxt: { fontSize: 10, fontWeight: '800', color: Colors.gray600 },
  typeBadge: {
    backgroundColor: '#F3EEFF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  typeBadgeTxt: { fontSize: 10, fontWeight: '700', color: Colors.primary },
  heroName: { fontSize: 16, fontWeight: '800', color: Colors.gray900 },
  heroMeta: { fontSize: 12, color: Colors.gray500, marginTop: 2 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F3EEFF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  statusPillTxt: { fontSize: 10, fontWeight: '800', color: Colors.primary },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  statCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ECEBF5',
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
  statLabel: { fontSize: 10, fontWeight: '600', color: Colors.gray500, marginBottom: 3 },
  statValue: { fontSize: 16, fontWeight: '800', color: Colors.gray900, letterSpacing: -0.3 },

  adminTabRow: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    padding: 4,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#ECEBF5',
    ...Shadow.sm,
  },
  adminTabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderRadius: Radius.md,
  },
  adminTabBtnActive: { backgroundColor: Colors.primary },
  adminTabTxt: { fontSize: 11, fontWeight: '600', color: Colors.gray600 },
  adminTabTxtActive: { color: Colors.white, fontWeight: '700' },

  listHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  listSectionTitle: { fontSize: 14, fontWeight: '700', color: Colors.gray900 },
  listCountText: { fontSize: 11, color: Colors.gray500, fontWeight: '500' },

  sectionCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  miniIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  cardHeading: { fontSize: 14, fontWeight: '800', color: Colors.gray900 },
  detailsTxt: { fontSize: 13, color: Colors.gray700, lineHeight: 20, marginBottom: 10 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 12,
  },
  infoLabel: { fontSize: 12, fontWeight: '600', color: Colors.gray500 },
  infoVal: { fontSize: 13, fontWeight: '600', color: Colors.gray900, flex: 1, textAlign: 'right' },

  devRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  devAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EAF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  devAvatarTxt: { fontSize: 12, fontWeight: '700', color: Colors.primary },
  itemTitle: { fontSize: 14, fontWeight: '700', color: Colors.gray900 },
  itemSub: { fontSize: 12, color: Colors.gray500, marginTop: 1 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  metaSmall: { fontSize: 12, color: Colors.gray500 },

  pctBadgePill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  pctBadge: { fontSize: 11, fontWeight: '700', color: Colors.primary },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E4E4E7',
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressFill: { height: '100%', backgroundColor: '#10B981', borderRadius: 4 },
  detailInfoGrid: { flexDirection: 'row', gap: 8 },
  detailInfoItem: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  detailInfoLabel: { fontSize: 9, fontWeight: '700', color: Colors.gray500, marginBottom: 3 },
  detailInfoValue: { fontSize: 13, fontWeight: '700', color: Colors.gray900 },

  cardActionsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginTop: 12,
    paddingTop: 10,
  },
  cardActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 36,
    gap: 6,
    borderRadius: Radius.md,
  },
  cardActionTxt: { fontSize: 12, fontWeight: '700' },
  receiptAmt: { fontSize: 15, fontWeight: '800' },

  paginationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  pageBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  pageBtnDisabled: { opacity: 0.5 },
  pageBtnTxt: { fontSize: 12, fontWeight: '700', color: Colors.primary },
  pageIndicator: { fontSize: 12, fontWeight: '600', color: Colors.gray600 },

  emptyStateBox: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    paddingVertical: 44,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: Colors.gray900, marginBottom: 4 },
  emptySub: { fontSize: 12, color: Colors.gray500, textAlign: 'center', maxWidth: 260 },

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
  optionRow: {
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
  optionRowActive: { borderColor: Colors.primary, backgroundColor: '#EFF6FF' },
  optionTxt: { fontSize: 13, fontWeight: '700', color: Colors.gray900 },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.gray600,
    marginTop: 10,
    marginBottom: 6,
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  textInput: {
    height: 46,
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#E4E4E7',
    paddingHorizontal: 14,
    fontSize: 13,
    color: Colors.gray900,
  },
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
});
