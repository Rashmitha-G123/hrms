import React, { useState, useCallback, useEffect, useMemo } from 'react';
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
  Image,
  Linking,
  Share,
} from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, Radius, Shadow, IconBox } from '../../design-system/tokens';
import { AppTopHeader } from '../../design-system/components/AppTopHeader';
import { KpiStatCard } from '../../design-system/components/KpiStatCard';
import { useAuth } from '../../context/AuthContext';
import {
  Employee,
  EmployeeStatusType,
  fetchEmployeeById,
  fetchEmployeesPaginatedApi,
  fetchEmployeeProjectsDetailApi,
  fetchEmployeeTasksDetailApi,
  fetchEmployeeLeavesDetailApi,
  exportEmployeeActivityLogsApi,
  updateEmployeeStatusApi,
  updateMyProfileApi,
  sendPasswordSetupLinkApi,
  sendForgotPasswordEmailApi,
  resolveEmployeeMediaUrl,
} from '../../services/employeeService';

const { width: SCREEN_W } = Dimensions.get('window');
const CARD_W = (SCREEN_W - 16 * 2 - 10) / 2;

const QUICK_STATUS_OPTIONS: Array<Exclude<EmployeeStatusType, 'draft'>> = [
  'active',
  'inactive',
  'probation',
  'permanent',
  'contract',
  'notice period',
  'resigned',
  'terminated',
];

const formatDateShort = (iso?: string) => {
  if (!iso) return 'N/A';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(iso).slice(0, 10);
  }
};

const getInitials = (name?: string) => {
  const parts = String(name || 'U').trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return String(name || 'U').slice(0, 2).toUpperCase();
};

const getStatusBadge = (status?: string) => {
  const s = (status || 'active').toLowerCase();
  if (s === 'active' || s === 'permanent' || s === 'approved' || s === 'completed') {
    return { bg: '#D1FAE5', border: '#A7F3D0', text: '#059669' };
  }
  if (s === 'probation' || s === 'contract' || s === 'in_progress' || s === 'in-progress') {
    return { bg: '#EFF6FF', border: '#BFDBFE', text: Colors.primary };
  }
  if (s === 'notice period' || s === 'pending' || s === 'draft') {
    return { bg: '#FEF3C7', border: '#FDE68A', text: '#D97706' };
  }
  return { bg: '#FEE2E2', border: '#FECACA', text: '#DC2626' };
};

export default function EmployeeDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, hasPermission } = useAuth();

  const canEdit = hasPermission('employee.edit');
  const canUpdateStatus = hasPermission('employee.status');
  const canViewProjects = hasPermission('project.view');
  const canViewTasks = hasPermission('task.view');
  const canViewEmployees = hasPermission('employee.view');
  const canExportActivity = hasPermission('dashboard.view');

  const [employee, setEmployee] = useState<Employee | null>(null);
  const [projects, setProjects] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [allEmployees, setAllEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);

  const [activeTab, setActiveTab] = useState<'profile' | 'projects' | 'tasks' | 'leaves' | 'hierarchy'>('profile');

  // Status Modal
  const [statusModalVisible, setStatusModalVisible] = useState(false);
  const [statusReason, setStatusReason] = useState('');
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Self-service My Profile Modal (for users editing own profile without employee.edit)
  const [selfEditVisible, setSelfEditVisible] = useState(false);
  const [selfPhone, setSelfPhone] = useState('');
  const [selfAddress, setSelfAddress] = useState('');
  const [selfSaving, setSelfSaving] = useState(false);

  // Activity Export Modal
  const [activityModalVisible, setActivityModalVisible] = useState(false);
  const [actStartDate, setActStartDate] = useState('');
  const [actEndDate, setActEndDate] = useState('');
  const [actAction, setActAction] = useState('');
  const [actExporting, setActExporting] = useState(false);

  useEffect(() => {
    setEmployee(null);
    setProjects([]);
    setTasks([]);
    setLeaves([]);
    setPhotoFailed(false);
    setActiveTab('profile');
  }, [id]);

  const loadDetail = useCallback(
    async (isPull = false) => {
      if (!id) return;
      if (!isPull) setLoading(true);
      try {
        const empRes = await fetchEmployeeById(id);
        const emp = empRes.employee;
        setEmployee(emp);

        const searchTerm = emp.name || emp.employeeId || '';
        const [projRes, taskRes, leaveRes, listRes] = await Promise.all([
          canViewProjects ? fetchEmployeeProjectsDetailApi(100).catch(() => []) : [],
          canViewTasks ? fetchEmployeeTasksDetailApi(100).catch(() => []) : [],
          searchTerm ? fetchEmployeeLeavesDetailApi(searchTerm, 100).catch(() => []) : [],
          canViewEmployees
            ? fetchEmployeesPaginatedApi({ page: 1, limit: 500 })
              .then((r) => r.employees)
              .catch(() => [])
            : [],
        ]);

        const empIdStr = String(emp._id);
        setProjects(
          (projRes || []).filter((p: any) =>
            Array.isArray(p.developers) &&
            p.developers.some((d: any) => String(typeof d === 'object' ? d._id || d.id : d) === empIdStr)
          )
        );
        setTasks(
          (taskRes || []).filter((t: any) =>
            Array.isArray(t.assignees) &&
            t.assignees.some((a: any) => String(typeof a === 'object' ? a._id || a.id : a) === empIdStr)
          )
        );
        setLeaves(Array.isArray(leaveRes) ? leaveRes : []);
        setAllEmployees(Array.isArray(listRes) ? listRes : []);
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Failed to load employee profile.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id, canViewProjects, canViewTasks, canViewEmployees]
  );

  useFocusEffect(
    useCallback(() => {
      loadDetail(false);
    }, [loadDetail])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadDetail(true);
  };

  // Reporting Hierarchy Computation
  const { managerChain, directReports } = useMemo(() => {
    if (!employee || allEmployees.length === 0) {
      return { managerChain: [] as Employee[], directReports: [] as Employee[] };
    }
    const byId = new Map<string, Employee>();
    allEmployees.forEach((e) => byId.set(String(e._id), e));

    // Walk up reportingManager.id chain safely with cycle guard
    const chain: Employee[] = [];
    const visited = new Set<string>([String(employee._id)]);
    let currMgrId = employee.employmentDetails?.reportingManager?.id;
    while (currMgrId && !visited.has(String(currMgrId))) {
      visited.add(String(currMgrId));
      const mgr = byId.get(String(currMgrId));
      if (mgr) {
        chain.unshift(mgr);
        currMgrId = mgr.employmentDetails?.reportingManager?.id;
      } else {
        break;
      }
    }

    const reports = allEmployees.filter(
      (e) =>
        String(e._id) !== String(employee._id) &&
        String(e.employmentDetails?.reportingManager?.id || '') === String(employee._id)
    );

    return { managerChain: chain, directReports: reports };
  }, [employee, allEmployees]);

  // Document entries extracted cleanly from employeePersonal
  const documentItems = useMemo(() => {
    const ep = employee?.employeePersonal || {};
    const list: Array<{ label: string; url: string }> = [];
    const singleMap: Array<[string, string | undefined]> = [
      ['PAN Card', ep.panCard],
      ['Aadhaar Card', ep.aadhaarCard],
      ['Bank Passbook', ep.bankPassbook],
      ['Offer Letter', ep.offerLetter],
      ['Experience Letter', ep.experienceLetter],
      ['Proof of Address', ep.proofOfAddress],
      ['Proof of DOB', ep.proofOfDOB],
      ['Income Tax Declaration', ep.incomeTaxDeclaration],
    ];
    singleMap.forEach(([label, path]) => {
      const url = resolveEmployeeMediaUrl(path);
      if (url) list.push({ label, url });
    });
    if (Array.isArray(ep.educationCertificates)) {
      ep.educationCertificates.forEach((path, idx) => {
        const url = resolveEmployeeMediaUrl(path);
        if (url) list.push({ label: `Education Certificate #${idx + 1}`, url });
      });
    }
    return list;
  }, [employee]);

  const handleStatusUpdate = async (nextStatus: string) => {
    if (!employee) return;
    const empCode = employee.employeeId || employee.employmentDetails?.employeeId;
    if (!empCode) {
      Alert.alert('Unavailable', 'Employee ID code is missing.');
      return;
    }
    setStatusUpdating(true);
    try {
      await updateEmployeeStatusApi(empCode, nextStatus, statusReason.trim() || undefined);
      setStatusModalVisible(false);
      setStatusReason('');
      loadDetail(true);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to update status.');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handlePasswordAction = async () => {
    if (!employee) return;
    try {
      if (employee.isPasswordSet) {
        const email = employee.email || employee.employeePersonal?.emailAddress;
        if (!email) {
          Alert.alert('Missing Email', 'Employee email is required to send reset email.');
          return;
        }
        const res = await sendForgotPasswordEmailApi(email);
        Alert.alert('Reset Sent', res.message || `Password reset link sent to ${email}.`);
      } else {
        const res = await sendPasswordSetupLinkApi({ id: employee._id });
        Alert.alert('Setup Link Sent', res.message || 'Password setup link sent successfully.');
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to trigger password email.');
    }
  };

  const handleSelfSave = async () => {
    if (!employee) return;
    setSelfSaving(true);
    try {
      await updateMyProfileApi(employee._id, {
        employeePersonal: {
          contactNumber: selfPhone.trim(),
          currentAddress: selfAddress.trim(),
        },
      });
      setSelfEditVisible(false);
      loadDetail(true);
      Alert.alert('Saved', 'Your profile was updated.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to update profile.');
    } finally {
      setSelfSaving(false);
    }
  };

  const handleExportActivity = async () => {
    if (!employee) return;
    setActExporting(true);
    try {
      const { blob, text, filename } = await exportEmployeeActivityLogsApi({
        userId: employee._id,
        action: actAction.trim() || undefined,
        startDate: actStartDate.trim() || undefined,
        endDate: actEndDate.trim() || undefined,
      });
      setActivityModalVisible(false);
      if (Platform.OS === 'web' && blob) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } else if (text) {
        await Share.share({ message: text, title: filename });
      } else {
        Alert.alert('Activity Export Ready', `Exported (${filename}) cleanly.`);
      }
    } catch (err: any) {
      Alert.alert('Export Error', err?.message || 'Failed to export activity logs.');
    } finally {
      setActExporting(false);
    }
  };

  const displayName = employee?.employeePersonal?.fullName || employee?.name || 'Employee Profile';
  const empCode = employee?.employeeId || employee?.employmentDetails?.employeeId || '';
  const photoUrl = resolveEmployeeMediaUrl(employee?.employeePersonal?.profilePhoto);
  const showPhoto = Boolean(photoUrl && !photoFailed);
  const isSelf = Boolean(user?._id && employee?._id && String(user._id) === String(employee._id));
  const statusStyle = getStatusBadge(employee?.status);

  const statsCards = [
    {
      label: 'Projects',
      value: projects.length,
      icon: 'briefcase-outline',
      color: '#428DFF',
      bgColor: '#EAF2FF',
      tab: 'projects' as const,
    },
    {
      label: 'Tasks',
      value: tasks.length,
      icon: 'checkmark-done-outline',
      color: '#6366F1',
      bgColor: '#EEF2FF',
      tab: 'tasks' as const,
    },
    {
      label: 'Leaves',
      value: leaves.length,
      icon: 'calendar-outline',
      color: '#10B981',
      bgColor: '#E6FAEE',
      tab: 'leaves' as const,
    },
    {
      label: 'Direct Reports',
      value: directReports.length,
      icon: 'git-network-outline',
      color: '#F59E0B',
      bgColor: '#FFF5E6',
      tab: 'hierarchy' as const,
    },
  ];

  return (
    <View style={s.root}>
      <AppTopHeader
        user={user}
        showBack
        onBack={() => router.replace('/(tabs)/employees' as any)}
      />

      <View style={s.pageTitleHeader}>
        <Text style={s.headerTitle} numberOfLines={1}>
          {displayName}
        </Text>
        {canEdit && employee ? (
          <TouchableOpacity
            style={s.headerEditBtn}
            onPress={() =>
              router.push({
                pathname: '/(tabs)/employees-form' as any,
                params: { id: employee._id, employeeData: JSON.stringify(employee) },
              })
            }
          >
            <Ionicons name="pencil-outline" size={14} color={Colors.primary} />
            <Text style={s.headerEditTxt}>Edit</Text>
          </TouchableOpacity>
        ) : isSelf && employee ? (
          <TouchableOpacity
            style={s.headerEditBtn}
            onPress={() => {
              setSelfPhone(employee.employeePersonal?.contactNumber || '');
              setSelfAddress(employee.employeePersonal?.currentAddress || '');
              setSelfEditVisible(true);
            }}
          >
            <Ionicons name="pencil-outline" size={14} color={Colors.primary} />
            <Text style={s.headerEditTxt}>Update</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {loading ? (
        <View style={s.loadingBox}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={s.loadingTxt}>Loading employee details...</Text>
        </View>
      ) : !employee ? (
        <View style={s.loadingBox}>
          <Ionicons name="alert-circle-outline" size={42} color={Colors.gray400} />
          <Text style={s.loadingTxt}>Employee record not found.</Text>
        </View>
      ) : (
        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
          }
        >
          {/* Identity Summary Card */}
          <View style={[s.heroCard, Shadow.sm]}>
            <View style={s.heroTop}>
              <View style={s.avatarWrap}>
                {showPhoto ? (
                  <Image
                    source={{ uri: photoUrl }}
                    style={s.avatarImg}
                    onError={() => setPhotoFailed(true)}
                  />
                ) : (
                  <Text style={s.avatarInitials}>{getInitials(displayName)}</Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.heroName}>{displayName}</Text>
                <Text style={s.heroSub}>
                  {[
                    employee.employmentDetails?.designation?.name,
                    employee.employmentDetails?.department?.name,
                  ]
                    .filter(Boolean)
                    .join(' • ') ||
                    employee.roleRef?.name ||
                    employee.role}
                </Text>
                <View style={s.heroBadges}>
                  {empCode ? (
                    <View style={s.codeBadge}>
                      <Text style={s.codeBadgeTxt}>{empCode}</Text>
                    </View>
                  ) : null}
                  <TouchableOpacity
                    disabled={!canUpdateStatus}
                    onPress={() => {
                      setStatusReason('');
                      setStatusModalVisible(true);
                    }}
                    style={[
                      s.statusPill,
                      { backgroundColor: statusStyle.bg, borderColor: statusStyle.border },
                    ]}
                  >
                    <Text style={[s.statusPillTxt, { color: statusStyle.text }]}>
                      {(employee.status || 'active').toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {(canEdit || canExportActivity) && (
              <View style={s.heroActions}>
                {canEdit && (
                  <TouchableOpacity style={s.heroActionBtn} onPress={handlePasswordAction}>
                    <Ionicons
                      name={employee.isPasswordSet ? 'key-outline' : 'mail-unread-outline'}
                      size={14}
                      color={Colors.primary}
                    />
                    <Text style={s.heroActionTxt}>
                      {employee.isPasswordSet ? 'Send Reset Link' : 'Send Setup Link'}
                    </Text>
                  </TouchableOpacity>
                )}
                {canExportActivity && (
                  <TouchableOpacity
                    style={[s.heroActionBtn, { backgroundColor: '#E6FAEE', borderColor: '#A7F3D0' }]}
                    onPress={() => setActivityModalVisible(true)}
                  >
                    <Ionicons name="download-outline" size={14} color="#059669" />
                    <Text style={[s.heroActionTxt, { color: '#059669' }]}>Export Activity</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>

          {/* 2x2 Stats Grid */}
          <View style={s.statsGrid}>
            {statsCards.map((st, idx) => (
              <KpiStatCard
                key={idx}
                label={st.label}
                value={st.value}
                icon={st.icon as any}
                color={st.color}
                bgColor={st.bgColor}
                width={CARD_W}
                onPress={() => setActiveTab(st.tab)}
              />
            ))}
          </View>

          {/* Segmented Navigation Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.tabRow}
          >
            {(
              [
                { key: 'profile', label: 'Profile' },
                ...(canViewProjects ? [{ key: 'projects', label: `Projects (${projects.length})` }] : []),
                ...(canViewTasks ? [{ key: 'tasks', label: `Tasks (${tasks.length})` }] : []),
                { key: 'leaves', label: `Leaves (${leaves.length})` },
                ...(canViewEmployees ? [{ key: 'hierarchy', label: 'Hierarchy' }] : []),
              ] as Array<{ key: typeof activeTab; label: string }>
            ).map((t) => {
              const active = activeTab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  style={[s.tabBtn, active && s.tabBtnActive]}
                  onPress={() => setActiveTab(t.key)}
                >
                  <Text style={[s.tabBtnTxt, active && s.tabBtnTxtActive]}>{t.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* TAB: PROFILE */}
          {activeTab === 'profile' && (
            <View style={{ gap: 12 }}>
              <View style={[s.card, Shadow.sm]}>
                <Text style={s.cardTitle}>Personal & Contact</Text>
                <InfoRow label="Email" value={employee.email || employee.employeePersonal?.emailAddress} />
                <InfoRow label="Phone" value={employee.employeePersonal?.contactNumber} />
                <InfoRow label="Gender" value={employee.employeePersonal?.gender} />
                <InfoRow label="Date of Birth" value={formatDateShort(employee.employeePersonal?.dateOfBirth)} />
                <InfoRow label="Marital Status" value={employee.employeePersonal?.maritalStatus} />
                <InfoRow label="Current Address" value={employee.employeePersonal?.currentAddress} />
                <InfoRow label="Permanent Address" value={employee.employeePersonal?.permanentAddress} />
                <InfoRow
                  label="Emergency Contact"
                  value={
                    employee.employeePersonal?.emergencyContactName
                      ? `${employee.employeePersonal.emergencyContactName} (${employee.employeePersonal?.emergencyContactNumber || 'N/A'})`
                      : employee.employeePersonal?.emergencyContactNumber
                  }
                />
              </View>

              <View style={[s.card, Shadow.sm]}>
                <Text style={s.cardTitle}>Employment & Shift</Text>
                <InfoRow label="Employee ID" value={empCode} />
                <InfoRow label="Role" value={employee.roleRef?.name || employee.role} />
                <InfoRow
                  label="Date of Joining"
                  value={formatDateShort(employee.employmentDetails?.dateOfJoining)}
                />
                <InfoRow label="Department" value={employee.employmentDetails?.department?.name} />
                <InfoRow
                  label="Sub-Department"
                  value={employee.employmentDetails?.subDepartment?.map((sd) => sd.name).join(', ')}
                />
                <InfoRow label="Designation" value={employee.employmentDetails?.designation?.name} />
                <InfoRow label="Employment Type" value={employee.employmentDetails?.employmentType} />
                <InfoRow label="Work Location" value={employee.employmentDetails?.workLocation} />
                <InfoRow
                  label="Reporting Manager"
                  value={employee.employmentDetails?.reportingManager?.name}
                />
                <InfoRow
                  label="Work Shift"
                  value={
                    employee.employmentDetails?.shift?.name
                      ? `${employee.employmentDetails.shift.name} (${employee.employmentDetails.shift.startTime} - ${employee.employmentDetails.shift.endTime})`
                      : undefined
                  }
                />
                <InfoRow label="Week Off" value={employee.employmentDetails?.weekOff?.join(', ')} />
                <InfoRow
                  label="Dashboard Access"
                  value={employee.dashboardAccess !== false ? 'Enabled' : 'Disabled'}
                />
              </View>

              {(employee.salaryDetails || employee.bankDetails || employee.statutoryCompliance) && (
                <View style={[s.card, Shadow.sm]}>
                  <Text style={s.cardTitle}>Salary, Bank & Statutory</Text>
                  <InfoRow
                    label="Salary Grade"
                    value={
                      typeof employee.salaryDetails?.grade === 'object'
                        ? employee.salaryDetails?.grade?.name
                        : employee.salaryDetails?.grade
                    }
                  />
                  <InfoRow
                    label="Annual CTC"
                    value={
                      employee.salaryDetails?.ctc
                        ? `₹${Number(employee.salaryDetails.ctc).toLocaleString('en-IN')}`
                        : undefined
                    }
                  />
                  <InfoRow label="Bank Name" value={employee.bankDetails?.bankName} />
                  <InfoRow label="Account Holder" value={employee.bankDetails?.accountHolderName} />
                  <InfoRow label="Account Number" value={employee.bankDetails?.accountNumber} />
                  <InfoRow label="IFSC Code" value={employee.bankDetails?.ifscCode} />
                  <InfoRow label="PAN Number" value={employee.statutoryCompliance?.panNumber} />
                  <InfoRow label="Aadhaar Number" value={employee.statutoryCompliance?.aadhaarNumber} />
                  <InfoRow label="PF / UAN" value={employee.statutoryCompliance?.pfNumber || employee.statutoryCompliance?.uanNumber} />
                  <InfoRow label="ESI Number" value={employee.statutoryCompliance?.esiNumber} />
                </View>
              )}

              {documentItems.length > 0 && (
                <View style={[s.card, Shadow.sm]}>
                  <Text style={s.cardTitle}>Documents ({documentItems.length})</Text>
                  <View style={{ gap: 8 }}>
                    {documentItems.map((doc, idx) => (
                      <TouchableOpacity
                        key={idx}
                        style={s.docItem}
                        onPress={() => Linking.openURL(doc.url).catch(() => Alert.alert('URL', doc.url))}
                      >
                        <Ionicons name="document-text-outline" size={18} color={Colors.primary} />
                        <Text style={s.docItemTxt}>{doc.label}</Text>
                        <Ionicons name="open-outline" size={16} color={Colors.gray400} />
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}
            </View>
          )}

          {/* TAB: PROJECTS */}
          {activeTab === 'projects' && (
            <View style={{ gap: 10 }}>
              {projects.length === 0 ? (
                <View style={s.emptyCard}>
                  <Ionicons name="briefcase-outline" size={36} color={Colors.gray300} />
                  <Text style={s.emptyTxt}>No assigned projects found for this employee.</Text>
                </View>
              ) : (
                projects.map((p: any) => {
                  const b = getStatusBadge(p.status);
                  return (
                    <TouchableOpacity
                      key={p._id}
                      style={[s.card, Shadow.sm]}
                      onPress={() =>
                        router.push({
                          pathname: '/(tabs)/project-detail' as any,
                          params: { id: p._id },
                        })
                      }
                    >
                      <View style={s.rowBetween}>
                        <Text style={s.itemTitle} numberOfLines={1}>
                          {p.name}
                        </Text>
                        <View style={[s.miniBadge, { backgroundColor: b.bg, borderColor: b.border }]}>
                          <Text style={[s.miniBadgeTxt, { color: b.text }]}>
                            {String(p.status || 'pending').replace(/_/g, ' ').toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      <Text style={s.itemSub}>
                        {p.company?.name ? `${p.company.name} • ` : ''}
                        {p.projectType || 'Project'} • Priority: {p.priority || 'Medium'}
                      </Text>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          )}

          {/* TAB: TASKS */}
          {activeTab === 'tasks' && (
            <View style={{ gap: 10 }}>
              {tasks.length === 0 ? (
                <View style={s.emptyCard}>
                  <Ionicons name="checkbox-outline" size={36} color={Colors.gray300} />
                  <Text style={s.emptyTxt}>No assigned tasks found for this employee.</Text>
                </View>
              ) : (
                tasks.map((t: any) => {
                  const b = getStatusBadge(t.status);
                  return (
                    <View key={t._id} style={[s.card, Shadow.sm]}>
                      <View style={s.rowBetween}>
                        <Text style={s.itemTitle} numberOfLines={1}>
                          {t.title}
                        </Text>
                        <View style={[s.miniBadge, { backgroundColor: b.bg, borderColor: b.border }]}>
                          <Text style={[s.miniBadgeTxt, { color: b.text }]}>
                            {String(t.status || 'todo').replace(/_/g, ' ').toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      <Text style={s.itemSub}>
                        {t.project?.name ? `${t.project.name} • ` : ''}
                        Priority: {t.priority || 'Medium'}
                        {t.dueDate ? ` • Due ${formatDateShort(t.dueDate)}` : ''}
                      </Text>
                    </View>
                  );
                })
              )}
            </View>
          )}

          {/* TAB: LEAVES */}
          {activeTab === 'leaves' && (
            <View style={{ gap: 10 }}>
              {leaves.length === 0 ? (
                <View style={s.emptyCard}>
                  <Ionicons name="calendar-outline" size={36} color={Colors.gray300} />
                  <Text style={s.emptyTxt}>No leave requests found for this employee.</Text>
                </View>
              ) : (
                leaves.map((lv: any, idx: number) => {
                  const b = getStatusBadge(lv.status);
                  return (
                    <View key={lv._id || idx} style={[s.card, Shadow.sm]}>
                      <View style={s.rowBetween}>
                        <Text style={s.itemTitle}>
                          {lv.leaveType?.name || lv.leaveName || lv.type || 'Leave Request'}
                        </Text>
                        <View style={[s.miniBadge, { backgroundColor: b.bg, borderColor: b.border }]}>
                          <Text style={[s.miniBadgeTxt, { color: b.text }]}>
                            {String(lv.status || 'pending').toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      <Text style={s.itemSub}>
                        {formatDateShort(lv.fromDate)} → {formatDateShort(lv.toDate)}
                        {lv.numberOfDays ? ` (${lv.numberOfDays}d)` : ''}
                      </Text>
                      {lv.reason ? <Text style={s.itemNotes}>{lv.reason}</Text> : null}
                    </View>
                  );
                })
              )}
            </View>
          )}

          {/* TAB: HIERARCHY */}
          {activeTab === 'hierarchy' && (
            <View style={{ gap: 12 }}>
              <View style={[s.card, Shadow.sm]}>
                <Text style={s.cardTitle}>Reporting Manager Chain</Text>
                {managerChain.length === 0 ? (
                  <Text style={s.itemSub}>
                    {employee.employmentDetails?.reportingManager?.name
                      ? `Reports to: ${employee.employmentDetails.reportingManager.name}`
                      : 'Top-level / No reporting manager assigned.'}
                  </Text>
                ) : (
                  <View style={{ gap: 8 }}>
                    {managerChain.map((mgr, i) => (
                      <TouchableOpacity
                        key={mgr._id}
                        style={s.hierNode}
                        onPress={() =>
                          router.push({
                            pathname: '/(tabs)/employee-detail' as any,
                            params: { id: mgr._id },
                          })
                        }
                      >
                        <Ionicons name="arrow-up-circle-outline" size={18} color={Colors.primary} />
                        <View style={{ flex: 1 }}>
                          <Text style={s.itemTitle}>{mgr.name}</Text>
                          <Text style={s.itemSub}>
                            Level {i + 1} • {mgr.employmentDetails?.designation?.name || mgr.role}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={16} color={Colors.gray400} />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>

              <View style={[s.card, Shadow.sm]}>
                <Text style={s.cardTitle}>Current Employee</Text>
                <View style={[s.hierNode, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                  <Ionicons name="person-circle-outline" size={20} color={Colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.itemTitle}>{displayName}</Text>
                    <Text style={s.itemSub}>
                      {employee.employmentDetails?.designation?.name || employee.role} • {empCode}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={[s.card, Shadow.sm]}>
                <Text style={s.cardTitle}>Direct Reports ({directReports.length})</Text>
                {directReports.length === 0 ? (
                  <Text style={s.itemSub}>No direct subordinates report to this employee.</Text>
                ) : (
                  <View style={{ gap: 8 }}>
                    {directReports.map((sub) => (
                      <TouchableOpacity
                        key={sub._id}
                        style={s.hierNode}
                        onPress={() =>
                          router.push({
                            pathname: '/(tabs)/employee-detail' as any,
                            params: { id: sub._id },
                          })
                        }
                      >
                        <Ionicons name="person-outline" size={18} color="#059669" />
                        <View style={{ flex: 1 }}>
                          <Text style={s.itemTitle}>{sub.name}</Text>
                          <Text style={s.itemSub}>
                            {sub.employmentDetails?.designation?.name || sub.role} •{' '}
                            {sub.employeeId}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={16} color={Colors.gray400} />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            </View>
          )}

          <View style={{ height: 110 }} />
        </ScrollView>
      )}

      {/* Quick Status Bottom Sheet */}
      <Modal
        visible={statusModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => !statusUpdating && setStatusModalVisible(false)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Update Status</Text>
              <TouchableOpacity
                onPress={() => setStatusModalVisible(false)}
                style={s.modalClose}
                disabled={statusUpdating}
              >
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={s.input}
              placeholder="Optional reason..."
              placeholderTextColor={Colors.gray400}
              value={statusReason}
              onChangeText={setStatusReason}
            />

            <ScrollView style={{ maxHeight: 280, marginTop: 10 }}>
              <View style={{ gap: 8 }}>
                {QUICK_STATUS_OPTIONS.map((stKey) => {
                  const active = (employee?.status || '').toLowerCase() === stKey;
                  return (
                    <TouchableOpacity
                      key={stKey}
                      style={[s.optionRow, active && s.optionRowActive]}
                      disabled={statusUpdating}
                      onPress={() => handleStatusUpdate(stKey)}
                    >
                      <Text style={s.optionTxt}>{stKey.toUpperCase()}</Text>
                      {active && <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Self-Service My Profile Modal */}
      <Modal
        visible={selfEditVisible}
        transparent
        animationType="slide"
        onRequestClose={() => !selfSaving && setSelfEditVisible(false)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Update My Contact Info</Text>
              <TouchableOpacity onPress={() => setSelfEditVisible(false)} style={s.modalClose}>
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>
            <Text style={s.fieldLabel}>Phone Number</Text>
            <TextInput
              style={s.input}
              placeholder="Phone number"
              placeholderTextColor={Colors.gray400}
              keyboardType="phone-pad"
              value={selfPhone}
              onChangeText={setSelfPhone}
            />
            <Text style={s.fieldLabel}>Current Address</Text>
            <TextInput
              style={[s.input, { minHeight: 70, textAlignVertical: 'top' }]}
              placeholder="Current address"
              placeholderTextColor={Colors.gray400}
              multiline
              value={selfAddress}
              onChangeText={setSelfAddress}
            />
            <TouchableOpacity
              style={[s.primaryBtn, { marginTop: 14 }, selfSaving && { opacity: 0.7 }]}
              onPress={handleSelfSave}
              disabled={selfSaving}
            >
              {selfSaving ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={s.primaryBtnTxt}>Save Changes</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Activity Export Modal */}
      <Modal
        visible={activityModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => !actExporting && setActivityModalVisible(false)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Export Activity Logs</Text>
              <TouchableOpacity
                onPress={() => setActivityModalVisible(false)}
                style={s.modalClose}
              >
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>
            <Text style={s.fieldLabel}>Action Filter (optional, e.g. login, check_in)</Text>
            <TextInput
              style={s.input}
              placeholder="All actions"
              placeholderTextColor={Colors.gray400}
              value={actAction}
              onChangeText={setActAction}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={s.fieldLabel}>Start Date</Text>
                <TextInput
                  style={s.input}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={Colors.gray400}
                  value={actStartDate}
                  onChangeText={setActStartDate}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.fieldLabel}>End Date</Text>
                <TextInput
                  style={s.input}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={Colors.gray400}
                  value={actEndDate}
                  onChangeText={setActEndDate}
                />
              </View>
            </View>
            <TouchableOpacity
              style={[s.primaryBtn, { marginTop: 16 }, actExporting && { opacity: 0.7 }]}
              onPress={handleExportActivity}
              disabled={actExporting}
            >
              {actExporting ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={s.primaryBtnTxt}>Export Activity Sheet</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const InfoRow = ({ label, value }: { label: string; value?: string | null }) => {
  if (!value) return null;
  return (
    <View style={s.infoRow}>
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoVal}>{value}</Text>
    </View>
  );
};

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
    flex: 1,
    marginRight: 10,
    letterSpacing: -0.3,
  },
  headerEditBtn: {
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
  headerEditTxt: { fontSize: Typography.fontSize.xs, fontWeight: '700', color: Colors.primary },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingTxt: { fontSize: 13, color: Colors.gray500, fontWeight: '500' },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 10 },

  heroCard: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#ECEBF5',
    marginBottom: 12,
    gap: 12,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarWrap: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: '#F3EEFF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: 58, height: 58, borderRadius: 18 },
  avatarInitials: { fontSize: 18, fontWeight: '700', color: Colors.primary },
  heroName: { fontSize: 16, fontWeight: '800', color: Colors.gray900 },
  heroSub: { fontSize: 12, fontWeight: '500', color: Colors.gray500, marginTop: 2 },
  heroBadges: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  codeBadge: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#ECEBF5',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  codeBadgeTxt: { fontSize: 10, fontWeight: '700', color: Colors.gray600 },
  statusPill: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  statusPillTxt: { fontSize: 10, fontWeight: '700' },

  heroActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  heroActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F3EEFF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  heroActionTxt: { fontSize: 11.5, fontWeight: '700', color: Colors.primary },

  // Stats 2x2 Grid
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
    ...(IconBox.shadow as any),
  },
  statContent: { flex: 1 },
  statLabel: { fontSize: 10, fontWeight: '600', color: Colors.gray500, textTransform: 'uppercase', marginBottom: 2 },
  statValue: { fontSize: 18, fontWeight: '800', color: Colors.gray900 },

  tabRow: { gap: 8, paddingBottom: 14 },
  tabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: '#ECEBF5',
  },
  tabBtnActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  tabBtnTxt: { fontSize: 12, fontWeight: '600', color: Colors.gray600 },
  tabBtnTxtActive: { color: Colors.white },

  card: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  cardTitle: { fontSize: 14, fontWeight: '700', color: '#163E57', marginBottom: 8 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 12,
  },
  infoLabel: { fontSize: 12, fontWeight: '600', color: Colors.gray500, flex: 0.9 },
  infoVal: { fontSize: 12, fontWeight: '600', color: '#163E57', flex: 1.3, textAlign: 'right' },

  docItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  docItemTxt: { flex: 1, fontSize: 12, fontWeight: '600', color: '#163E57' },

  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  itemTitle: { fontSize: 13, fontWeight: '700', color: '#163E57', flex: 1 },
  itemSub: { fontSize: 12, color: Colors.gray500, marginTop: 4 },
  itemNotes: { fontSize: 12, color: '#45556C', marginTop: 6 },
  miniBadge: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  miniBadgeTxt: { fontSize: 9, fontWeight: '700' },

  hierNode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },

  emptyCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    gap: 8,
  },
  emptyTxt: { fontSize: 12, color: Colors.gray500, fontWeight: '500', textAlign: 'center' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(13,38,56,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    paddingBottom: Platform.OS === 'ios' ? 28 : 20,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: '#163E57' },
  modalClose: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: '#45556C', marginTop: 10, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Colors.gray800,
    backgroundColor: '#F8FAFC',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#F8FAFC',
  },
  optionRowActive: { borderColor: Colors.primary, backgroundColor: '#EFF6FF' },
  optionTxt: { fontSize: 13, fontWeight: '700', color: '#163E57' },
  primaryBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnTxt: { fontSize: 13, fontWeight: '700', color: Colors.white },
});
