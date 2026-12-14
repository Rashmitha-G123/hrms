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
  TextInput,
  Modal,
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Linking,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { Colors, Typography, Spacing, Radius, Shadow, IconBox } from '../../design-system/tokens';
import { AppTopHeader } from '../../design-system/components/AppTopHeader';
import { KpiStatCard } from '../../design-system/components/KpiStatCard';
import { useAuth } from '../../context/AuthContext';
import {
  Employee,
  EmployeeQuota,
  EmployeeStatusType,
  EmployeeUploadAsset,
  fetchEmployeesPaginatedApi,
  updateEmployeeStatusApi,
  deleteEmployeeApi,
  exportEmployeesApi,
  bulkUploadEmployeesApi,
  getEmployeeTemplateUrl,
  sendPasswordSetupLinkApi,
  sendForgotPasswordEmailApi,
  fetchDepartmentsForEmployeeApi,
  resolveEmployeeMediaUrl,
} from '../../services/employeeService';

const { width: SCREEN_W } = Dimensions.get('window');
const CARD_W = (SCREEN_W - 16 * 2 - 10) / 2;

const STATUS_FILTER_OPTIONS = [
  'All',
  'active',
  'probation',
  'permanent',
  'contract',
  'notice period',
  'inactive',
  'resigned',
  'terminated',
  'draft',
] as const;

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

const getInitials = (name?: string) => {
  const parts = String(name || 'U').trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return String(name || 'U').slice(0, 2).toUpperCase();
};

const getStatusBadge = (status?: string) => {
  const s = (status || 'active').toLowerCase();
  if (s === 'active' || s === 'permanent') {
    return { label: s.toUpperCase(), bg: '#D1FAE5', border: '#A7F3D0', text: '#059669' };
  }
  if (s === 'probation' || s === 'contract') {
    return { label: s.toUpperCase(), bg: '#EFF6FF', border: '#BFDBFE', text: Colors.primary };
  }
  if (s === 'notice period' || s === 'draft') {
    return { label: s.toUpperCase(), bg: '#FEF3C7', border: '#FDE68A', text: '#D97706' };
  }
  return { label: s.toUpperCase(), bg: '#FEE2E2', border: '#FECACA', text: '#DC2626' };
};

export default function EmployeesScreen() {
  const router = useRouter();
  const { user, hasPermission, hasAnyPermission } = useAuth();

  const canViewList = hasAnyPermission([
    'employee.view',
    'lead.view',
    'lead.assign',
    'lead.edit',
    'lead.create',
    'task.view',
    'task.create',
    'task.edit',
    'project.view',
    'project.create',
    'project.edit',
  ]);
  const canViewOne = hasPermission('employee.view_one');
  const canCreate = hasPermission('employee.create');
  const canEdit = hasPermission('employee.edit');
  const canDelete = hasPermission('employee.delete');
  const canUpdateStatus = hasPermission('employee.status');
  const canImport = hasPermission('employee.import');
  const canExport = hasPermission('employee.export');
  const canViewDepts = hasPermission('department.view');

  // List state
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [quota, setQuota] = useState<EmployeeQuota | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalEmployees, setTotalEmployees] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const limit = 12;

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [deptFilter, setDeptFilter] = useState<string>('All');
  const [departmentsList, setDepartmentsList] = useState<string[]>([]);
  const [showFilterModal, setShowFilterModal] = useState(false);

  // Quick Status Modal
  const [statusTarget, setStatusTarget] = useState<Employee | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Bulk Import Modal
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    fileName?: string;
    totalRows?: number;
    uploaded?: number;
    failed?: number;
    failedRecords?: any[];
  } | null>(null);

  // Export Loading
  const [exporting, setExporting] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!canViewDepts) return;
    fetchDepartmentsForEmployeeApi(1, 1000)
      .then((res) => {
        const names = (res.departments || []).map((d) => d.name).filter(Boolean);
        setDepartmentsList(Array.from(new Set(names)));
      })
      .catch(() => { });
  }, [canViewDepts]);

  const loadEmployees = useCallback(
    async (pageNum = page, isPull = false) => {
      if (!canViewList) {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (!isPull) setLoading(true);
      try {
        const res = await fetchEmployeesPaginatedApi({
          page: pageNum,
          limit,
          search: searchQuery.trim(),
          department: deptFilter,
          status: statusFilter,
        });
        setEmployees(res.employees || []);
        setTotalEmployees(res.pagination?.total ?? (res.employees?.length || 0));
        setTotalPages(Math.max(1, res.pagination?.totalPages ?? 1));
        if (res.quota) setQuota(res.quota);
      } catch (err: any) {
        console.warn('Failed to fetch employees:', err?.message);
        setEmployees([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, searchQuery, deptFilter, statusFilter, canViewList]
  );

  useFocusEffect(
    useCallback(() => {
      loadEmployees(page, false);
    }, [page, loadEmployees])
  );

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      loadEmployees(1, false);
    }, 350);
    return () => clearTimeout(t);
  }, [searchQuery, deptFilter, statusFilter]);

  const onRefresh = () => {
    setRefreshing(true);
    loadEmployees(page, true);
  };

  // Available department options (API list merged with loaded employees)
  const departmentOptions = useMemo(() => {
    const set = new Set<string>(departmentsList);
    employees.forEach((e) => {
      const d = e.employmentDetails?.department?.name;
      if (d) set.add(d);
    });
    return ['All', ...Array.from(set)];
  }, [departmentsList, employees]);

  // Stats metrics matching other modules & web directory (excludes quota superadmin seat)
  const [serverActiveTotal, setServerActiveTotal] = useState<number | null>(null);

  useEffect(() => {
    if (!canViewList) return;
    if (statusFilter === 'All' && !searchQuery && deptFilter === 'All' && totalEmployees > employees.length) {
      fetchEmployeesPaginatedApi({ page: 1, limit: 1, status: 'active' })
        .then((r) => setServerActiveTotal(r.pagination?.total ?? null))
        .catch(() => setServerActiveTotal(null));
    } else {
      setServerActiveTotal(null);
    }
  }, [canViewList, statusFilter, searchQuery, deptFilter, totalEmployees, employees.length]);

  const activeCount = useMemo(() => {
    if (serverActiveTotal !== null && statusFilter === 'All' && !searchQuery && deptFilter === 'All') {
      return serverActiveTotal;
    }
    return employees.filter((e) => {
      const s = (e.status || '').toLowerCase();
      return s === 'active' || s === 'permanent';
    }).length;
  }, [employees, serverActiveTotal, statusFilter, searchQuery, deptFilter]);

  const probationCount = useMemo(
    () =>
      employees.filter((e) => {
        const s = (e.status || '').toLowerCase();
        return s === 'probation' || s === 'contract' || s === 'notice period';
      }).length,
    [employees]
  );

  const inactiveCount = useMemo(
    () =>
      employees.filter((e) => {
        const s = (e.status || '').toLowerCase();
        return s === 'inactive' || s === 'resigned' || s === 'terminated' || s === 'draft';
      }).length,
    [employees]
  );

  const statsCards = [
    {
      label: 'Total Employees',
      value: totalEmployees,
      icon: 'people-outline',
      color: '#428DFF',
      bgColor: '#EAF2FF',
      filter: 'All',
    },
    {
      label: 'Active Staff',
      value: activeCount,
      icon: 'checkmark-circle-outline',
      color: '#10B981',
      bgColor: '#E6FAEE',
      filter: 'active',
    },
    {
      label: 'Probation / Contract',
      value: probationCount,
      icon: 'hourglass-outline',
      color: '#F59E0B',
      bgColor: '#FFF5E6',
      filter: 'probation',
    },
    {
      label: 'Inactive / Draft',
      value: inactiveCount,
      icon: 'person-remove-outline',
      color: '#6366F1',
      bgColor: '#EEF2FF',
      filter: 'inactive',
    },
  ];

  // Handlers
  const handleAddPress = () => {
    if (quota && (!quota.allowEmployeeCreation || quota.isQuotaExceeded)) {
      Alert.alert(
        'Quota Reached',
        `Employee seat limit reached (${quota.activeCount}/${quota.maxEmployees}). Please upgrade your workspace plan to add more employees.`
      );
      return;
    }
    router.push({
      pathname: '/(tabs)/employees-form' as any,
      params: { id: '', employeeData: '' },
    });
  };

  const handleOpenDetail = (emp: Employee) => {
    if (!canViewOne && emp._id !== user?._id) {
      Alert.alert('Permission Required', 'You need employee.view_one permission to open employee details.');
      return;
    }
    router.push({
      pathname: '/(tabs)/employee-detail' as any,
      params: { id: emp._id },
    });
  };

  const handleStatusChange = async (nextStatus: string) => {
    if (!statusTarget) return;
    const empCode = statusTarget.employeeId || statusTarget.employmentDetails?.employeeId;
    if (!empCode) {
      Alert.alert('Unavailable', 'Employee ID code is required to update status.');
      return;
    }
    setStatusUpdating(true);
    try {
      await updateEmployeeStatusApi(empCode, nextStatus, statusReason.trim() || undefined);
      setStatusTarget(null);
      setStatusReason('');
      loadEmployees(page, true);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to update employee status.');
    } finally {
      setStatusUpdating(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteEmployeeApi(deleteTarget._id);
      const nextPage = employees.length === 1 && page > 1 ? page - 1 : page;
      if (nextPage !== page) setPage(nextPage);
      setDeleteTarget(null);
      await loadEmployees(nextPage, true);
      Alert.alert('Deleted', 'Employee deleted successfully.');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to delete employee.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const { blob, emptyMessage, filename } = await exportEmployeesApi();
      if (emptyMessage) {
        Alert.alert('Export', emptyMessage);
        return;
      }
      if (Platform.OS === 'web' && blob) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } else {
        Alert.alert(
          'Export Ready',
          `Employees spreadsheet (${filename}) generated cleanly. Download via web portal if needed on this device.`
        );
      }
    } catch (err: any) {
      Alert.alert('Export Error', err?.message || 'Failed to export employees.');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadTemplate = () => {
    const url = getEmployeeTemplateUrl();
    Linking.openURL(url).catch(() => {
      Alert.alert('Template URL', url);
    });
  };

  const handlePickBulkFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-excel',
          'text/csv',
          '*/*',
        ],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const doc = result.assets[0];
      if (doc.size && doc.size > 10 * 1024 * 1024) {
        Alert.alert('File Too Large', 'Bulk upload file must be 10 MB or smaller.');
        return;
      }
      const asset: EmployeeUploadAsset = {
        uri: doc.uri,
        name: doc.name || 'employees.xlsx',
        type: doc.mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        file: (doc as any).file,
        size: doc.size,
      };
      setImporting(true);
      setImportResult(null);
      const res = await bulkUploadEmployeesApi(asset);
      setImportResult(res);
      loadEmployees(1, true);
    } catch (err: any) {
      Alert.alert('Import Error', err?.message || 'Failed to bulk import employees.');
    } finally {
      setImporting(false);
    }
  };

  const handlePasswordLink = async (emp: Employee) => {
    if (!emp.email && !emp.employeePersonal?.emailAddress && !emp._id) return;
    try {
      if (emp.isPasswordSet) {
        const email = emp.email || emp.employeePersonal?.emailAddress;
        if (!email) {
          Alert.alert('Missing Email', 'Employee email is required to send a reset link.');
          return;
        }
        const res = await sendForgotPasswordEmailApi(email);
        Alert.alert('Reset Link Sent', res.message || `Password reset email sent to ${email}.`);
      } else {
        const res = await sendPasswordSetupLinkApi({ id: emp._id });
        Alert.alert('Setup Link Sent', res.message || 'Password setup link sent successfully.');
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to send password link.');
    }
  };

  const activeFilterCount = (deptFilter !== 'All' ? 1 : 0) + (statusFilter !== 'All' ? 1 : 0);

  return (
    <View style={s.root}>
      <AppTopHeader user={user} showBack={false} />

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
        }
      >
        {/* Seat Quota Banner if available */}
        {quota && quota.maxEmployees > 0 && (
          <View
            style={[
              s.quotaBanner,
              quota.isQuotaExceeded || !quota.allowEmployeeCreation ? s.quotaBannerWarn : null,
            ]}
          >
            <Ionicons
              name={quota.isQuotaExceeded ? 'warning-outline' : 'shield-checkmark-outline'}
              size={15}
              color={quota.isQuotaExceeded ? '#DC2626' : Colors.primary}
            />
            <Text
              style={[
                s.quotaTxt,
                quota.isQuotaExceeded ? { color: '#DC2626' } : null,
              ]}
            >
              Workspace Seats: {quota.activeCount} / {quota.maxEmployees} active
              {quota.isQuotaExceeded ? ' (Quota Exceeded)' : ''}
            </Text>
          </View>
        )}

        {/* 2x2 Stats Cards Grid */}
        <View style={s.statsGrid}>
          {statsCards.map((st, idx) => {
            const isSelected = statusFilter === st.filter && st.filter !== 'All';
            return (
              <KpiStatCard
                key={idx}
                label={st.label}
                value={st.value}
                icon={st.icon as any}
                color={st.color}
                bgColor={st.bgColor}
                width={CARD_W}
                selected={isSelected}
                onPress={() =>
                  setStatusFilter((prev) => (prev === st.filter ? 'All' : st.filter))
                }
              />
            );
          })}
        </View>

        {/* White Employee Directory Management Card */}
        <View style={[s.dirCard, Shadow.sm]}>
          <View style={s.dirHead}>
            <View style={s.dirIconBox}>
              <Ionicons name="people-outline" size={20} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.dirTitle}>EMPLOYEE DIRECTORY</Text>
              <Text style={s.dirSub}>Manage and monitor organization workforce</Text>
            </View>
          </View>

          <View style={s.searchFilterRow}>
            <View style={s.searchBox}>
              <Ionicons name="search-outline" size={16} color={Colors.gray400} />
              <TextInput
                style={s.searchInput}
                placeholder="Search ID, Name or Email..."
                placeholderTextColor={Colors.gray400}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={16} color={Colors.gray400} />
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
                color={activeFilterCount > 0 ? Colors.white : Colors.primary}
              />
              {activeFilterCount > 0 && (
                <View style={s.filterBadge}>
                  <Text style={s.filterBadgeTxt}>{activeFilterCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {(canCreate || canImport || canExport) && (
            <View style={s.dirActionsRow}>
              {canImport && (
                <TouchableOpacity
                  style={s.dirOutlineBtn}
                  onPress={() => {
                    setImportResult(null);
                    setImportModalVisible(true);
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons name="cloud-upload-outline" size={15} color={Colors.gray700} />
                  <Text style={s.dirOutlineTxt}>Bulk Upload</Text>
                </TouchableOpacity>
              )}
              {canExport && (
                <TouchableOpacity
                  style={s.dirOutlineBtn}
                  onPress={handleExport}
                  disabled={exporting}
                  activeOpacity={0.8}
                >
                  {exporting ? (
                    <ActivityIndicator size="small" color={Colors.primary} />
                  ) : (
                    <>
                      <Ionicons name="download-outline" size={15} color={Colors.gray700} />
                      <Text style={s.dirOutlineTxt}>Export</Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
              {canCreate && (
                <TouchableOpacity style={s.dirPrimaryBtn} onPress={handleAddPress} activeOpacity={0.85}>
                  <Ionicons name="add" size={16} color={Colors.white} />
                  <Text style={s.dirPrimaryTxt}>Add Employee</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Horizontal Status Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.chipsRow}
          >
            {STATUS_FILTER_OPTIONS.map((opt) => {
              const active = statusFilter === opt;
              return (
                <TouchableOpacity
                  key={opt}
                  style={[s.chip, active && s.chipActive]}
                  onPress={() => setStatusFilter(opt)}
                  activeOpacity={0.8}
                >
                  <Text style={[s.chipTxt, active && s.chipTxtActive]}>
                    {opt === 'All' ? 'All' : opt.replace(/\b\w/g, (c) => c.toUpperCase())}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Employee List */}
        {!canViewList ? (
          <View style={s.emptyBox}>
            <Ionicons name="lock-closed-outline" size={40} color={Colors.gray400} />
            <Text style={s.emptyTitle}>Access Restricted</Text>
            <Text style={s.emptySub}>
              You do not have employee.view permission to view the directory.
            </Text>
          </View>
        ) : loading ? (
          <View style={s.loadingBox}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={s.loadingTxt}>Loading employees...</Text>
          </View>
        ) : employees.length === 0 ? (
          <View style={s.emptyBox}>
            <Ionicons name="people-outline" size={44} color={Colors.gray300} />
            <Text style={s.emptyTitle}>No Employees Found</Text>
            <Text style={s.emptySub}>
              {searchQuery || activeFilterCount > 0
                ? 'Try clearing your search or status/department filters.'
                : 'Tap Add above to onboard your first employee.'}
            </Text>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {employees.map((emp) => {
              const displayName = emp.employeePersonal?.fullName || emp.name || 'Employee';
              const empCode = emp.employeeId || emp.employmentDetails?.employeeId || 'N/A';
              const photoUrl = resolveEmployeeMediaUrl(emp.employeePersonal?.profilePhoto);
              const showPhoto = Boolean(photoUrl && !failedImages[emp._id]);
              const badge = getStatusBadge(emp.status);
              const deptName = emp.employmentDetails?.department?.name;
              const desigName = emp.employmentDetails?.designation?.name;
              const phone = emp.employeePersonal?.contactNumber;
              const workLoc = emp.employmentDetails?.workLocation;
              const mgrName = emp.employmentDetails?.reportingManager?.name;

              return (
                <TouchableOpacity
                  key={emp._id}
                  style={[s.card, Shadow.sm]}
                  activeOpacity={0.85}
                  onPress={() => handleOpenDetail(emp)}
                >
                  {/* Top Row: Avatar + Identity + Status Badge */}
                  <View style={s.cardTop}>
                    <View style={s.avatarWrap}>
                      {showPhoto ? (
                        <Image
                          source={{ uri: photoUrl }}
                          style={s.avatarImg}
                          onError={() => setFailedImages((p) => ({ ...p, [emp._id]: true }))}
                        />
                      ) : (
                        <Text style={s.avatarInitials}>{getInitials(displayName)}</Text>
                      )}
                    </View>

                    <View style={{ flex: 1 }}>
                      <View style={s.nameRow}>
                        <Text style={s.empName} numberOfLines={1}>
                          {displayName}
                        </Text>
                        <View style={s.codeBadge}>
                          <Text style={s.codeBadgeTxt}>{empCode}</Text>
                        </View>
                      </View>
                      <Text style={s.roleSub} numberOfLines={1}>
                        {[desigName, deptName].filter(Boolean).join(' • ') ||
                          emp.roleRef?.name ||
                          emp.role ||
                          'Employee'}
                      </Text>
                    </View>

                    <TouchableOpacity
                      disabled={!canUpdateStatus}
                      onPress={(e) => {
                        e?.stopPropagation?.();
                        setStatusReason('');
                        setStatusTarget(emp);
                      }}
                      style={[
                        s.statusBadge,
                        { backgroundColor: badge.bg, borderColor: badge.border },
                      ]}
                    >
                      <Text style={[s.statusBadgeTxt, { color: badge.text }]}>{badge.label}</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Meta Info Pills */}
                  <View style={s.metaWrap}>
                    {emp.email ? (
                      <View style={s.metaPill}>
                        <Ionicons name="mail-outline" size={12} color={Colors.gray500} />
                        <Text style={s.metaPillTxt} numberOfLines={1}>
                          {emp.email}
                        </Text>
                      </View>
                    ) : null}
                    {phone ? (
                      <View style={s.metaPill}>
                        <Ionicons name="call-outline" size={12} color={Colors.gray500} />
                        <Text style={s.metaPillTxt}>{phone}</Text>
                      </View>
                    ) : null}
                    {workLoc ? (
                      <View style={s.metaPill}>
                        <Ionicons name="location-outline" size={12} color={Colors.gray500} />
                        <Text style={s.metaPillTxt}>{workLoc}</Text>
                      </View>
                    ) : null}
                    {mgrName ? (
                      <View style={s.metaPill}>
                        <Ionicons name="git-network-outline" size={12} color={Colors.gray500} />
                        <Text style={s.metaPillTxt}>Mgr: {mgrName}</Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Card Footer */}
                  <View style={s.cardFooter}>
                    <View style={s.roleChip}>
                      <Ionicons name="shield-outline" size={12} color={Colors.primary} />
                      <Text style={s.roleChipTxt} numberOfLines={1}>
                        {emp.roleRef?.name || emp.role || 'employee'}
                      </Text>
                    </View>

                    <View style={s.cardActions}>
                      {canEdit && (
                        <TouchableOpacity
                          style={s.iconActionBtn}
                          onPress={(e) => {
                            e?.stopPropagation?.();
                            handlePasswordLink(emp);
                          }}
                        >
                          <Ionicons
                            name={emp.isPasswordSet ? 'key-outline' : 'mail-unread-outline'}
                            size={15}
                            color="#0284C7"
                          />
                        </TouchableOpacity>
                      )}
                      {canEdit && (
                        <TouchableOpacity
                          style={s.iconActionBtn}
                          onPress={(e) => {
                            e?.stopPropagation?.();
                            router.push({
                              pathname: '/(tabs)/employees-form' as any,
                              params: { id: emp._id, employeeData: JSON.stringify(emp) },
                            });
                          }}
                        >
                          <Ionicons name="create-outline" size={15} color={Colors.primary} />
                        </TouchableOpacity>
                      )}
                      {canDelete && (
                        <TouchableOpacity
                          style={[s.iconActionBtn, { backgroundColor: '#FEE2E2' }]}
                          onPress={(e) => {
                            e?.stopPropagation?.();
                            setDeleteTarget(emp);
                          }}
                        >
                          <Ionicons name="trash-outline" size={15} color="#DC2626" />
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <View style={s.paginationRow}>
            <TouchableOpacity
              style={[s.pageBtn, page <= 1 && s.pageBtnDisabled]}
              disabled={page <= 1}
              onPress={() => setPage((p) => Math.max(1, p - 1))}
            >
              <Ionicons name="chevron-back" size={16} color={page <= 1 ? Colors.gray400 : Colors.primary} />
              <Text style={[s.pageBtnTxt, page <= 1 && { color: Colors.gray400 }]}>Prev</Text>
            </TouchableOpacity>
            <Text style={s.pageInfo}>
              Page {page} of {totalPages}
            </Text>
            <TouchableOpacity
              style={[s.pageBtn, page >= totalPages && s.pageBtnDisabled]}
              disabled={page >= totalPages}
              onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <Text style={[s.pageBtnTxt, page >= totalPages && { color: Colors.gray400 }]}>Next</Text>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={page >= totalPages ? Colors.gray400 : Colors.primary}
              />
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Filter Modal (Department + Status) */}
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
                <Text style={s.modalTitle}>Filter Employees</Text>
                <Text style={s.modalSub}>Filter by department or employment status</Text>
              </View>
              <TouchableOpacity onPress={() => setShowFilterModal(false)} style={s.modalClose}>
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            <Text style={s.filterSectionLabel}>Department</Text>
            <ScrollView style={{ maxHeight: 170 }} showsVerticalScrollIndicator={false}>
              <View style={s.filterChipWrap}>
                {departmentOptions.map((d) => {
                  const active = deptFilter === d;
                  return (
                    <TouchableOpacity
                      key={d}
                      style={[s.filterChoice, active && s.filterChoiceActive]}
                      onPress={() => setDeptFilter(d)}
                    >
                      <Text style={[s.filterChoiceTxt, active && s.filterChoiceTxtActive]}>
                        {d}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <Text style={[s.filterSectionLabel, { marginTop: 14 }]}>Status</Text>
            <View style={s.filterChipWrap}>
              {STATUS_FILTER_OPTIONS.map((st) => {
                const active = statusFilter === st;
                return (
                  <TouchableOpacity
                    key={st}
                    style={[s.filterChoice, active && s.filterChoiceActive]}
                    onPress={() => setStatusFilter(st)}
                  >
                    <Text style={[s.filterChoiceTxt, active && s.filterChoiceTxtActive]}>
                      {st === 'All' ? 'All' : st.replace(/\b\w/g, (c) => c.toUpperCase())}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={[s.modalActions, { marginTop: 18 }]}>
              <TouchableOpacity
                style={s.modalCancelBtn}
                onPress={() => {
                  setDeptFilter('All');
                  setStatusFilter('All');
                  setShowFilterModal(false);
                }}
              >
                <Text style={s.modalCancelTxt}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={s.modalApplyBtn}
                onPress={() => setShowFilterModal(false)}
              >
                <Text style={s.modalApplyTxt}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Quick Status Update Bottom Sheet (PUT /api/hr/updateStatus?employeeId=...&status=...) */}
      <Modal
        visible={Boolean(statusTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => !statusUpdating && setStatusTarget(null)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.modalTitle}>Update Employee Status</Text>
                <Text style={s.modalSub} numberOfLines={1}>
                  {statusTarget?.name} ({statusTarget?.employeeId || 'N/A'})
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setStatusTarget(null)}
                style={s.modalClose}
                disabled={statusUpdating}
              >
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={s.reasonInput}
              placeholder="Optional reason for status change..."
              placeholderTextColor={Colors.gray400}
              value={statusReason}
              onChangeText={setStatusReason}
            />

            <ScrollView style={{ maxHeight: 280 }} showsVerticalScrollIndicator={false}>
              <View style={{ gap: 8, marginBottom: 16 }}>
                {QUICK_STATUS_OPTIONS.map((stKey) => {
                  const active = (statusTarget?.status || '').toLowerCase() === stKey;
                  return (
                    <TouchableOpacity
                      key={stKey}
                      style={[s.statusOptionRow, active && s.statusOptionRowActive]}
                      disabled={statusUpdating}
                      onPress={() => handleStatusChange(stKey)}
                    >
                      <Text style={[s.statusOptionTxt, active && { color: Colors.primary }]}>
                        {stKey.toUpperCase()}
                      </Text>
                      {statusUpdating && active ? (
                        <ActivityIndicator size="small" color={Colors.primary} />
                      ) : active ? (
                        <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Bulk Import Bottom Sheet */}
      <Modal
        visible={importModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => !importing && setImportModalVisible(false)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.modalTitle}>Bulk Import Employees</Text>
                <Text style={s.modalSub}>Upload .xlsx, .xls, or .csv (max 10 MB)</Text>
              </View>
              <TouchableOpacity
                onPress={() => setImportModalVisible(false)}
                style={s.modalClose}
                disabled={importing}
              >
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            <View style={{ gap: 10, marginBottom: 16 }}>
              <TouchableOpacity
                style={s.exportOptionBtn}
                onPress={handleDownloadTemplate}
                disabled={importing}
              >
                <View style={[s.exportIconBox, { backgroundColor: '#EAF2FF' }]}>
                  <Ionicons name="document-outline" size={18} color={Colors.primary} />
                </View>
                <Text style={s.exportOptionTxt}>Download Excel Template</Text>
                <Ionicons name="open-outline" size={16} color={Colors.gray400} />
              </TouchableOpacity>

              <TouchableOpacity
                style={s.exportOptionBtn}
                onPress={handlePickBulkFile}
                disabled={importing}
              >
                <View style={[s.exportIconBox, { backgroundColor: '#E6FAEE' }]}>
                  <Ionicons name="cloud-upload-outline" size={18} color="#059669" />
                </View>
                <Text style={s.exportOptionTxt}>
                  {importing ? 'Uploading Sheet...' : 'Select & Upload File'}
                </Text>
                {importing ? (
                  <ActivityIndicator size="small" color="#059669" />
                ) : (
                  <Ionicons name="chevron-forward" size={16} color={Colors.gray400} />
                )}
              </TouchableOpacity>
            </View>

            {importResult && (
              <View style={s.importSummaryBox}>
                <Text style={s.importSummaryTitle}>
                  Import Result ({importResult.fileName || 'File'})
                </Text>
                <Text style={s.importSummaryLine}>
                  Total Rows: {importResult.totalRows ?? 0} | Uploaded: {importResult.uploaded ?? 0} | Failed:{' '}
                  {importResult.failed ?? 0}
                </Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Delete Confirmation Bottom Sheet */}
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
                <Text style={[s.modalTitle, { color: '#DC2626' }]}>Delete Employee</Text>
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
                <Text style={{ fontWeight: '700' }}>{deleteTarget?.name}</Text> (
                {deleteTarget?.employeeId || 'N/A'})?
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
  scrollContent: { paddingHorizontal: 16, paddingTop: 12 },

  quotaBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F3EEFF',
    borderColor: '#DDD6FE',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  quotaBannerWarn: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  quotaTxt: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.gray700,
  },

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
    ...(IconBox.shadow as any),
  },
  statContent: { flex: 1 },
  statLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.gray500,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.gray900,
  },

  dirCard: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#ECEBF5',
    marginBottom: 14,
  },
  dirHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  dirIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F3EEFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dirTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.gray900,
    letterSpacing: 0.2,
  },
  dirSub: {
    fontSize: 11.5,
    color: Colors.gray500,
    marginTop: 1,
  },

  // Search & Filter
  searchFilterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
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
  searchInput: {
    flex: 1,
    fontSize: Typography.fontSize.sm,
    color: Colors.gray800,
    paddingVertical: 0,
  },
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
  filterBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  filterBadgeTxt: {
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  dirActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  dirOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ECEBF5',
    backgroundColor: Colors.white,
  },
  dirOutlineTxt: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.gray700,
  },
  dirPrimaryBtn: {
    flex: 1,
    minWidth: 120,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: Colors.primary,
  },
  dirPrimaryTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.white,
  },

  chipsRow: {
    gap: 8,
    paddingBottom: 2,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipTxt: {
    fontSize: 12,
    fontWeight: '600',
    color: '#45556C',
  },
  chipTxtActive: {
    color: Colors.white,
  },

  // Employee Cards
  card: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    gap: 10,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#EAF2FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: 46,
    height: 46,
    borderRadius: 23,
  },
  avatarInitials: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primary,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  empName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#163E57',
    flexShrink: 1,
  },
  codeBadge: {
    backgroundColor: '#F3F4F6',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  codeBadgeTxt: {
    fontSize: 10,
    fontWeight: '700',
    color: '#45556C',
  },
  roleSub: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.gray500,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  statusBadgeTxt: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  metaWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    maxWidth: '100%',
  },
  metaPillTxt: {
    fontSize: 11,
    fontWeight: '500',
    color: '#45556C',
    flexShrink: 1,
  },

  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  roleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  roleChipTxt: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.primary,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconActionBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Pagination
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingHorizontal: 4,
  },
  pageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  pageBtnDisabled: { opacity: 0.5 },
  pageBtnTxt: { fontSize: 12, fontWeight: '600', color: Colors.primary },
  pageInfo: { fontSize: 12, fontWeight: '600', color: '#45556C' },

  loadingBox: { paddingVertical: 48, alignItems: 'center', gap: 10 },
  loadingTxt: { fontSize: 13, fontWeight: '500', color: Colors.gray500 },
  emptyBox: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#163E57', marginTop: 4 },
  emptySub: { fontSize: 12, fontWeight: '500', color: Colors.gray500, textAlign: 'center' },

  // Modals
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: '#163E57' },
  modalSub: { fontSize: 12, fontWeight: '500', color: Colors.gray500, marginTop: 2 },
  modalClose: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterSectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#163E57',
    marginBottom: 8,
  },
  filterChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChoice: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#F8FAFC',
  },
  filterChoiceActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterChoiceTxt: { fontSize: 12, fontWeight: '600', color: '#45556C' },
  filterChoiceTxtActive: { color: Colors.white },

  reasonInput: {
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Colors.gray800,
    backgroundColor: '#F8FAFC',
    marginBottom: 12,
  },
  statusOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#F8FAFC',
  },
  statusOptionRowActive: {
    borderColor: Colors.primary,
    backgroundColor: '#EFF6FF',
  },
  statusOptionTxt: { fontSize: 13, fontWeight: '700', color: '#163E57' },

  exportOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#F8FAFC',
  },
  exportIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportOptionTxt: { flex: 1, fontSize: 13, fontWeight: '600', color: '#163E57' },
  importSummaryBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  importSummaryTitle: { fontSize: 13, fontWeight: '700', color: '#163E57', marginBottom: 4 },
  importSummaryLine: { fontSize: 12, fontWeight: '500', color: '#45556C' },

  deleteWarnBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  deleteWarnTxt: { flex: 1, fontSize: 13, color: '#7F1D1D', lineHeight: 18 },
  modalActions: { flexDirection: 'row', gap: 10 },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    alignItems: 'center',
    backgroundColor: Colors.white,
  },
  modalCancelTxt: { fontSize: 13, fontWeight: '700', color: '#45556C' },
  modalApplyBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: Colors.primary,
  },
  modalApplyTxt: { fontSize: 13, fontWeight: '700', color: Colors.white },
  deleteConfirmBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DC2626',
  },
  deleteConfirmTxt: { fontSize: 13, fontWeight: '700', color: Colors.white },
});
