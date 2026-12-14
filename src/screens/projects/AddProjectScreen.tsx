import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Platform,
  StatusBar,
  KeyboardAvoidingView,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { Colors, Typography, Spacing, Radius, Shadow } from '../../design-system/tokens';
import { AppTopHeader } from '../../design-system/components/AppTopHeader';
import { useAuth } from '../../context/AuthContext';
import {
  Project,
  ProjectUploadAsset,
  DepartmentItem,
  fetchProjectsApi,
  createProjectApi,
  updateProjectApi,
  fetchDepartmentsApi,
} from '../../services/projectService';
import { fetchCompanySelectionApi } from '../../services/companyService';
import { fetchEmployeesSelectionApi } from '../../services/employeeService';

const PRIORITIES = ['High', 'Medium', 'Low'] as const;

const PROJECT_TYPES = [
  'Web Application',
  'Mobile App',
  'Website Development',
  'Design',
  'Digital Marketing',
  'SEO',
  'AMC',
] as const;

const STATUSES: Array<'pending' | 'in_progress' | 'completed' | 'on_hold'> = [
  'pending',
  'in_progress',
  'completed',
  'on_hold',
];

const MAX_FILE_BYTES = 5 * 1024 * 1024;

export default function AddProjectScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; projectData?: string }>();
  const { user, hasPermission } = useAuth();

  const projectIdParam = params.id ? String(params.id).trim() : '';
  const isEdit = Boolean(projectIdParam);

  const canAssign = hasPermission('project.assign');
  const canViewDepts = hasPermission('department.view');
  const canViewValue = hasPermission('project.value');
  const canViewDocs = hasPermission('project.documents');
  const canViewDetails = hasPermission('project.details');

  const [loadingInitial, setLoadingInitial] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Dropdown Data
  const [companiesList, setCompaniesList] = useState<any[]>([]);
  const [companySearch, setCompanySearch] = useState('');
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [departmentsList, setDepartmentsList] = useState<DepartmentItem[]>([]);
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>('All');
  const [devSearch, setDevSearch] = useState('');

  // Picker Modals
  const [showCompanyModal, setShowCompanyModal] = useState(false);
  const [showTypeModal, setShowTypeModal] = useState(false);
  const [showDevsModal, setShowDevsModal] = useState(false);

  // Form Fields
  const [companyId, setCompanyId] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [name, setName] = useState('');
  const [priority, setPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [projectType, setProjectType] = useState<string>('Web Application');
  const [status, setStatus] = useState<'pending' | 'in_progress' | 'completed' | 'on_hold'>('pending');
  const [technology, setTechnology] = useState('');
  const [startDate, setStartDate] = useState('');
  const [deadlineDate, setDeadlineDate] = useState('');
  const [deadlineHours, setDeadlineHours] = useState('');
  const [projectValue, setProjectValue] = useState('');
  const [details, setDetails] = useState('');
  const [selectedDevelopers, setSelectedDevelopers] = useState<string[]>([]);
  const [newDocuments, setNewDocuments] = useState<ProjectUploadAsset[]>([]);
  const [existingDocCount, setExistingDocCount] = useState(0);

  const resetForm = () => {
    setCompanyId('');
    setCompanyName('');
    setName('');
    setPriority('Medium');
    setProjectType('Web Application');
    setStatus('pending');
    setTechnology('');
    setStartDate('');
    setDeadlineDate('');
    setDeadlineHours('');
    setProjectValue('');
    setDetails('');
    setSelectedDevelopers([]);
    setNewDocuments([]);
    setExistingDocCount(0);
    setFieldErrors({});
  };

  const populateFields = (p: Project) => {
    if (!p) return;
    if (typeof p.company === 'object' && p.company?._id) {
      setCompanyId(p.company._id);
      setCompanyName(p.company.name || '');
    } else if (typeof p.company === 'string') {
      setCompanyId(p.company);
    }
    setName(p.name || '');
    if (p.priority === 'High' || p.priority === 'Medium' || p.priority === 'Low') {
      setPriority(p.priority);
    }
    if (p.projectType) setProjectType(p.projectType);
    if (
      p.status === 'pending' ||
      p.status === 'in_progress' ||
      p.status === 'completed' ||
      p.status === 'on_hold'
    ) {
      setStatus(p.status);
    }
    setTechnology(p.technology || '');
    setStartDate(p.startDate ? String(p.startDate).slice(0, 10) : '');
    setDeadlineDate(p.deadlineDate ? String(p.deadlineDate).slice(0, 10) : '');
    setDeadlineHours(p.deadlineHours !== undefined ? String(p.deadlineHours) : '');
    setProjectValue(p.projectValue !== undefined ? String(p.projectValue) : '');
    setDetails(p.details || '');
    if (Array.isArray(p.developers)) {
      setSelectedDevelopers(
        p.developers.map((d: any) => (typeof d === 'string' ? d : d?._id)).filter(Boolean)
      );
    }
    setExistingDocCount(Array.isArray(p.documents) ? p.documents.length : 0);
    setNewDocuments([]);
  };

  // Load lookup dropdowns
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [compRes, empRes, deptRes] = await Promise.all([
          fetchCompanySelectionApi({ page: 1, limit: 100 }).catch(() => null),
          canAssign ? fetchEmployeesSelectionApi(1, 100).catch(() => null) : null,
          canAssign && canViewDepts ? fetchDepartmentsApi(1, 100).catch(() => null) : null,
        ]);
        if (!active) return;
        if (compRes?.items) setCompaniesList(compRes.items);
        if (empRes?.employees) setEmployeesList(empRes.employees);
        if (deptRes?.departments) setDepartmentsList(deptRes.departments);
      } catch (err) {
        console.warn('Error loading project lookup options:', err);
      }
    })();
    return () => {
      active = false;
    };
  }, [canAssign, canViewDepts]);

  // Populate on Edit or Reset on Add
  useEffect(() => {
    if (!projectIdParam) {
      resetForm();
      return;
    }

    let populated = false;
    if (params.projectData && params.projectData.trim() !== '') {
      try {
        const parsed = JSON.parse(params.projectData);
        populateFields(parsed);
        populated = true;
      } catch {
        // ignore JSON parse errors
      }
    }

    (async () => {
      if (!populated) setLoadingInitial(true);
      try {
        const res = await fetchProjectsApi(1, 1, { _id: projectIdParam });
        if (res.items?.[0]) {
          populateFields(res.items[0]);
        }
      } catch (err) {
        console.warn('Failed to fetch project by _id:', err);
      } finally {
        setLoadingInitial(false);
      }
    })();
  }, [projectIdParam, params.projectData]);

  // Filtered Companies in Picker Modal
  const filteredCompanies = useMemo(() => {
    const q = companySearch.trim().toLowerCase();
    if (!q) return companiesList;
    return companiesList.filter(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.companyId || '').toLowerCase().includes(q)
    );
  }, [companiesList, companySearch]);

  // Filtered Developers in Picker Modal (Department + Search)
  const filteredEmployees = useMemo(() => {
    const q = devSearch.trim().toLowerCase();
    return employeesList.filter((emp) => {
      const empDept =
        typeof emp.department === 'object'
          ? emp.department?.name || emp.department?._id || ''
          : emp.department || emp.employmentDetails?.department?.name || '';
      const matchDept =
        selectedDeptFilter === 'All' ||
        empDept.toLowerCase() === selectedDeptFilter.toLowerCase();
      const matchSearch =
        !q ||
        (emp.name || '').toLowerCase().includes(q) ||
        (emp.email || '').toLowerCase().includes(q);
      return matchDept && matchSearch;
    });
  }, [employeesList, selectedDeptFilter, devSearch]);

  const toggleDeveloper = (empId: string) => {
    setSelectedDevelopers((prev) =>
      prev.includes(empId) ? prev.filter((x) => x !== empId) : [...prev, empId]
    );
  };

  const handlePickDocuments = async () => {
    if (newDocuments.length >= 5) {
      Alert.alert('Limit Reached', 'Maximum 5 documents can be uploaded at a time.');
      return;
    }
    try {
      const result = await DocumentPicker.getDocumentAsync({
        multiple: true,
        copyToCacheDirectory: true,
        type: '*/*',
      });
      if (result.canceled || !result.assets?.length) return;

      const added: ProjectUploadAsset[] = [];
      for (const asset of result.assets) {
        if (newDocuments.length + added.length >= 5) break;
        if (asset.size && asset.size > MAX_FILE_BYTES) {
          Alert.alert('File Too Large', `${asset.name} exceeds 5 MB limit.`);
          continue;
        }
        added.push({
          uri: asset.uri,
          name: asset.name || 'document',
          type: asset.mimeType || 'application/octet-stream',
          file: (asset as any).file,
          size: asset.size,
        });
      }
      if (added.length > 0) {
        setNewDocuments((prev) => [...prev, ...added].slice(0, 5));
      }
    } catch (err: any) {
      Alert.alert('Picker Error', err?.message || 'Unable to select files.');
    }
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!companyId) errs.companyId = 'Client company is required';
    if (!name.trim()) errs.name = 'Project name is required';
    if (!projectType.trim()) errs.projectType = 'Project type is required';
    if (
      startDate.trim() &&
      deadlineDate.trim() &&
      new Date(deadlineDate.trim()) < new Date(startDate.trim())
    ) {
      errs.deadlineDate = 'Deadline must be on or after start date';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) {
      Alert.alert('Required Fields', 'Please check the highlighted fields.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, any> = {
        companyId,
        name: name.trim(),
        priority,
        projectType,
        technology: technology.trim(),
        details: details.trim(),
        deadlineHours: deadlineHours.trim() ? Number(deadlineHours.trim()) || 0 : 0,
        projectValue: projectValue.trim() ? Number(projectValue.trim()) || 0 : 0,
      };

      if (startDate.trim()) payload.startDate = startDate.trim();
      if (deadlineDate.trim()) payload.deadlineDate = deadlineDate.trim();
      if (isEdit) payload.status = status;
      if (canAssign) payload.developers = selectedDevelopers;

      if (isEdit && projectIdParam) {
        await updateProjectApi(projectIdParam, payload, newDocuments);
        resetForm();
        router.replace('/(tabs)/projects' as any);
        Alert.alert('Success', 'Project updated successfully!');
      } else {
        await createProjectApi(payload, newDocuments);
        resetForm();
        router.replace('/(tabs)/projects' as any);
        Alert.alert('Success', 'Project created successfully!');
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || `Failed to ${isEdit ? 'update' : 'create'} project.`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={s.root}>
      <AppTopHeader
        user={user}
        showBack
        onBack={() => router.replace('/(tabs)/projects' as any)}
      />

      <View style={s.pageTitleHeader}>
        <View style={s.pageTitleRow}>
          <Text style={s.headerTitle} numberOfLines={1}>
            {isEdit ? 'Edit Project' : 'Add Project'}
          </Text>
          <View style={s.badgeSmall}>
            <Text style={s.badgeSmallTxt}>{priority}</Text>
          </View>
        </View>
      </View>

      {loadingInitial ? (
        <View style={s.centerLoading}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={{ marginTop: 10, color: Colors.gray500, fontSize: 13 }}>
            Loading project details...
          </Text>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 20}
        >
          <ScrollView
            style={s.scroll}
            contentContainerStyle={s.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Basic Details Card */}
            <View style={[s.sectionCard, Shadow.sm]}>
              <Text style={s.groupHeading}>Project Details</Text>

              <View style={s.fieldCol}>
                <Text style={s.fieldLabel}>
                  Client Company <Text style={s.req}>*</Text>
                </Text>
                <TouchableOpacity
                  style={[s.selectBox, !!fieldErrors.companyId && s.inputError]}
                  onPress={() => setShowCompanyModal(true)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[s.selectValTxt, !companyName && { color: Colors.gray400, fontWeight: '400' }]}
                    numberOfLines={1}
                  >
                    {companyName || 'Select client company'}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color={Colors.gray400} />
                </TouchableOpacity>
                {!!fieldErrors.companyId && <Text style={s.errTxt}>{fieldErrors.companyId}</Text>}
              </View>

              <View style={s.fieldCol}>
                <Text style={s.fieldLabel}>
                  Project Name <Text style={s.req}>*</Text>
                </Text>
                <TextInput
                  style={[s.inputBox, !!fieldErrors.name && s.inputError]}
                  placeholder="e.g. Mobile Attendance App"
                  placeholderTextColor={Colors.gray400}
                  value={name}
                  onChangeText={(v) => {
                    setName(v);
                    if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: '' }));
                  }}
                />
                {!!fieldErrors.name && <Text style={s.errTxt}>{fieldErrors.name}</Text>}
              </View>

              <View style={s.fieldCol}>
                <Text style={s.fieldLabel}>
                  Project Type <Text style={s.req}>*</Text>
                </Text>
                <TouchableOpacity
                  style={s.selectBox}
                  onPress={() => setShowTypeModal(true)}
                  activeOpacity={0.8}
                >
                  <Text style={s.selectValTxt} numberOfLines={1}>
                    {projectType}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color={Colors.gray400} />
                </TouchableOpacity>
              </View>

              <View style={s.fieldCol}>
                <Text style={s.fieldLabel}>
                  Priority <Text style={s.req}>*</Text>
                </Text>
                <View style={s.tabToggleRow}>
                  {PRIORITIES.map((pr) => (
                    <TouchableOpacity
                      key={pr}
                      style={[s.tabToggleBtn, priority === pr && s.tabToggleBtnActive]}
                      onPress={() => setPriority(pr)}
                    >
                      <Text style={[s.tabToggleTxt, priority === pr && s.tabToggleTxtActive]}>
                        {pr}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {isEdit && (
                <View style={s.fieldCol}>
                  <Text style={s.fieldLabel}>Status</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {STATUSES.map((stKey) => {
                      const active = status === stKey;
                      return (
                        <TouchableOpacity
                          key={stKey}
                          style={[s.statusChip, active && s.statusChipActive]}
                          onPress={() => setStatus(stKey)}
                        >
                          <Text style={[s.statusChipTxt, active && s.statusChipTxtActive]}>
                            {stKey.replace(/_/g, ' ').toUpperCase()}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              <View style={[s.fieldCol, { marginBottom: 0 }]}>
                <Text style={s.fieldLabel}>Technology Stack</Text>
                <TextInput
                  style={s.inputBox}
                  placeholder="e.g. React Native, Node.js, MongoDB"
                  placeholderTextColor={Colors.gray400}
                  value={technology}
                  onChangeText={setTechnology}
                />
              </View>
            </View>

            {/* Timeline & Budget Card */}
            <View style={[s.sectionCard, Shadow.sm]}>
              <Text style={s.groupHeading}>Timeline & Budget</Text>

              <View style={s.formRow}>
                <View style={[s.fieldCol, { flex: 1 }]}>
                  <Text style={s.fieldLabel}>Start Date</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={Colors.gray400}
                    value={startDate}
                    onChangeText={setStartDate}
                  />
                </View>

                <View style={[s.fieldCol, { flex: 1 }]}>
                  <Text style={s.fieldLabel}>Deadline Date</Text>
                  <TextInput
                    style={[s.inputBox, !!fieldErrors.deadlineDate && s.inputError]}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={Colors.gray400}
                    value={deadlineDate}
                    onChangeText={(v) => {
                      setDeadlineDate(v);
                      if (fieldErrors.deadlineDate) {
                        setFieldErrors((p) => ({ ...p, deadlineDate: '' }));
                      }
                    }}
                  />
                  {!!fieldErrors.deadlineDate && (
                    <Text style={s.errTxt}>{fieldErrors.deadlineDate}</Text>
                  )}
                </View>
              </View>

              <View style={s.formRow}>
                <View style={[s.fieldCol, { flex: 1, marginBottom: 0 }]}>
                  <Text style={s.fieldLabel}>Est. Hours</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="e.g. 240"
                    placeholderTextColor={Colors.gray400}
                    keyboardType="numeric"
                    value={deadlineHours}
                    onChangeText={setDeadlineHours}
                  />
                </View>

                {(canViewValue || !isEdit) && (
                  <View style={[s.fieldCol, { flex: 1, marginBottom: 0 }]}>
                    <Text style={s.fieldLabel}>Project Value (₹)</Text>
                    <TextInput
                      style={s.inputBox}
                      placeholder="e.g. 180000"
                      placeholderTextColor={Colors.gray400}
                      keyboardType="numeric"
                      value={projectValue}
                      onChangeText={setProjectValue}
                    />
                  </View>
                )}
              </View>
            </View>

            {/* Scope / Details */}
            {(canViewDetails || !isEdit) && (
              <View style={[s.sectionCard, Shadow.sm]}>
                <Text style={s.groupHeading}>Scope & Notes</Text>
                <TextInput
                  style={[s.inputBox, { height: 90, textAlignVertical: 'top', paddingTop: 10 }]}
                  multiline
                  placeholder="Describe project deliverables, milestones, or scope..."
                  placeholderTextColor={Colors.gray400}
                  value={details}
                  onChangeText={setDetails}
                />
              </View>
            )}

            {/* Developer Assignment (project.assign) */}
            {canAssign && (
              <View style={[s.sectionCard, Shadow.sm]}>
                <View style={s.cardHeadRow}>
                  <View>
                    <Text style={s.groupHeading}>Assigned Developers</Text>
                    <Text style={s.helperTxt}>
                      {selectedDevelopers.length} team member
                      {selectedDevelopers.length === 1 ? '' : 's'} selected
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={s.uploadBtn}
                    onPress={() => setShowDevsModal(true)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="people-outline" size={14} color={Colors.primary} />
                    <Text style={s.uploadBtnTxt}>Select Team</Text>
                  </TouchableOpacity>
                </View>

                {selectedDevelopers.length > 0 && (
                  <View style={s.chipList}>
                    {selectedDevelopers.map((devId) => {
                      const emp = employeesList.find((e) => e._id === devId);
                      return (
                        <TouchableOpacity
                          key={devId}
                          style={s.selectedPill}
                          onPress={() => toggleDeveloper(devId)}
                        >
                          <Text style={s.selectedPillTxt}>{emp?.name || devId.slice(-6)}</Text>
                          <Ionicons name="close-circle" size={14} color={Colors.primary} />
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            )}

            {/* Documents Upload (max 5 files, 5MB each) */}
            {(canViewDocs || !isEdit) && (
              <View style={[s.sectionCard, Shadow.sm]}>
                <View style={s.cardHeadRow}>
                  <View>
                    <Text style={s.groupHeading}>Project Documents</Text>
                    <Text style={s.helperTxt}>
                      Up to 5 files (max 5 MB each)
                      {existingDocCount > 0 ? ` • ${existingDocCount} uploaded` : ''}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={s.uploadBtn}
                    onPress={handlePickDocuments}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="attach-outline" size={15} color={Colors.primary} />
                    <Text style={s.uploadBtnTxt}>Attach</Text>
                  </TouchableOpacity>
                </View>

                {newDocuments.map((doc, idx) => (
                  <View key={`${doc.name}-${idx}`} style={s.docRow}>
                    <Ionicons name="document-text-outline" size={16} color={Colors.primary} />
                    <Text style={s.docName} numberOfLines={1}>
                      {doc.name}
                    </Text>
                    <TouchableOpacity
                      onPress={() =>
                        setNewDocuments((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <Ionicons name="trash-outline" size={16} color="#DC2626" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            {/* Action Buttons */}
            <View style={s.btnRow}>
              <TouchableOpacity
                style={s.cancelBtn}
                onPress={() => router.replace('/(tabs)/projects' as any)}
                disabled={submitting}
                activeOpacity={0.8}
              >
                <Text style={s.cancelBtnTxt}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[s.createBtn, submitting && { opacity: 0.65 }]}
                onPress={handleSubmit}
                disabled={submitting}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <Ionicons
                      name={isEdit ? 'save-outline' : 'checkmark-circle-outline'}
                      size={18}
                      color="#fff"
                    />
                    <Text style={s.createBtnTxt}>
                      {isEdit ? 'Save Changes' : 'Create Project'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <View style={{ height: 110 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* Client Company Picker Modal */}
      <Modal
        visible={showCompanyModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCompanyModal(false)}
      >
        <TouchableOpacity
          style={s.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowCompanyModal(false)}
        >
          <View style={s.modalCard} onStartShouldSetResponder={() => true}>
            <View style={s.modalCardHeader}>
              <Text style={s.modalCardHeaderTxt}>SELECT CLIENT COMPANY</Text>
              <TouchableOpacity onPress={() => setShowCompanyModal(false)}>
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <View style={s.modalSearchBox}>
              <Ionicons name="search-outline" size={16} color={Colors.gray400} />
              <TextInput
                style={s.modalSearchInput}
                placeholder="Search company..."
                placeholderTextColor={Colors.gray400}
                value={companySearch}
                onChangeText={setCompanySearch}
              />
            </View>
            <ScrollView style={{ maxHeight: 320 }}>
              {filteredCompanies.map((c) => {
                const selected = companyId === c._id;
                return (
                  <TouchableOpacity
                    key={c._id}
                    style={[s.dropdownRow, selected && s.dropdownRowActive]}
                    onPress={() => {
                      setCompanyId(c._id);
                      setCompanyName(c.name);
                      setFieldErrors((p) => ({ ...p, companyId: '' }));
                      setShowCompanyModal(false);
                    }}
                  >
                    <View>
                      <Text style={[s.dropdownRowTxt, selected && s.dropdownRowTxtActive]}>
                        {c.name}
                      </Text>
                      {!!c.companyId && (
                        <Text
                          style={{
                            fontSize: 11,
                            color: selected ? 'rgba(255,255,255,0.85)' : Colors.gray400,
                          }}
                        >
                          {c.companyId}
                        </Text>
                      )}
                    </View>
                    {selected && <Ionicons name="checkmark" size={18} color="#FFFFFF" />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Project Type Picker Modal */}
      <Modal
        visible={showTypeModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowTypeModal(false)}
      >
        <TouchableOpacity
          style={s.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowTypeModal(false)}
        >
          <View style={s.modalCard} onStartShouldSetResponder={() => true}>
            <View style={s.modalCardHeader}>
              <Text style={s.modalCardHeaderTxt}>SELECT PROJECT TYPE</Text>
              <TouchableOpacity onPress={() => setShowTypeModal(false)}>
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 340 }}>
              {PROJECT_TYPES.map((pt) => {
                const selected = projectType === pt;
                return (
                  <TouchableOpacity
                    key={pt}
                    style={[s.dropdownRow, selected && s.dropdownRowActive]}
                    onPress={() => {
                      setProjectType(pt);
                      setShowTypeModal(false);
                    }}
                  >
                    <Text style={[s.dropdownRowTxt, selected && s.dropdownRowTxtActive]}>{pt}</Text>
                    {selected && <Ionicons name="checkmark" size={18} color="#FFFFFF" />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Developers Multi-Select Modal with Department Filter */}
      <Modal
        visible={showDevsModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowDevsModal(false)}
      >
        <View style={s.bottomOverlay}>
          <View style={s.bottomCard}>
            <View style={s.bottomHeader}>
              <View>
                <Text style={s.bottomTitle}>Assign Developers</Text>
                <Text style={s.helperTxt}>{selectedDevelopers.length} selected</Text>
              </View>
              <TouchableOpacity onPress={() => setShowDevsModal(false)} style={s.modalClose}>
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            <View style={s.modalSearchBox}>
              <Ionicons name="search-outline" size={16} color={Colors.gray400} />
              <TextInput
                style={s.modalSearchInput}
                placeholder="Search employees..."
                placeholderTextColor={Colors.gray400}
                value={devSearch}
                onChangeText={setDevSearch}
              />
            </View>

            {canViewDepts && departmentsList.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 10 }}
                contentContainerStyle={{ gap: 6 }}
              >
                <TouchableOpacity
                  style={[s.deptChip, selectedDeptFilter === 'All' && s.deptChipActive]}
                  onPress={() => setSelectedDeptFilter('All')}
                >
                  <Text
                    style={[
                      s.deptChipTxt,
                      selectedDeptFilter === 'All' && s.deptChipTxtActive,
                    ]}
                  >
                    All Depts
                  </Text>
                </TouchableOpacity>
                {departmentsList.map((dept) => {
                  const active = selectedDeptFilter === dept.name;
                  return (
                    <TouchableOpacity
                      key={dept._id}
                      style={[s.deptChip, active && s.deptChipActive]}
                      onPress={() => setSelectedDeptFilter(dept.name)}
                    >
                      <Text style={[s.deptChipTxt, active && s.deptChipTxtActive]}>
                        {dept.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            <ScrollView style={{ maxHeight: 310 }}>
              {filteredEmployees.map((emp) => {
                const checked = selectedDevelopers.includes(emp._id);
                return (
                  <TouchableOpacity
                    key={emp._id}
                    style={[s.devRow, checked && s.devRowActive]}
                    onPress={() => toggleDeveloper(emp._id)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={s.devName}>{emp.name}</Text>
                      <Text style={s.devSub}>
                        {emp.email}
                        {emp.designation ? ` • ${typeof emp.designation === 'object' ? emp.designation.name : emp.designation}` : ''}
                      </Text>
                    </View>
                    <Ionicons
                      name={checked ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={checked ? Colors.primary : Colors.gray400}
                    />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={[s.createBtn, { marginTop: 12, marginBottom: Platform.OS === 'ios' ? 28 : 16 }]}
              onPress={() => setShowDevsModal(false)}
            >
              <Text style={s.createBtnTxt}>Done ({selectedDevelopers.length})</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  pageTitleHeader: {
    paddingHorizontal: Spacing[4],
    paddingTop: 10,
    paddingBottom: 6,
  },
  pageTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.gray900,
    letterSpacing: -0.3,
    flex: 1,
    marginRight: 8,
  },
  badgeSmall: {
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  badgeSmallTxt: { fontSize: 11, fontWeight: '700', color: Colors.primary },

  centerLoading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 10 },

  sectionCard: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#ECEBF5',
  },
  cardHeadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  groupHeading: { fontSize: 14, fontWeight: '800', color: Colors.gray900, marginBottom: 8 },
  helperTxt: { fontSize: 11, color: Colors.gray500 },
  formRow: { flexDirection: 'row', gap: 10 },
  fieldCol: { marginBottom: 12 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: Colors.gray700, marginBottom: 6 },
  req: { color: '#EF4444' },
  inputBox: {
    height: 44,
    borderWidth: 1.5,
    borderColor: '#E4E4E7',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    fontSize: 13,
    color: Colors.gray900,
    backgroundColor: '#F9FAFB',
  },
  inputError: { borderColor: '#EF4444', backgroundColor: '#FEF2F2' },
  errTxt: { fontSize: 11, color: '#EF4444', fontWeight: '600', marginTop: 4 },
  selectBox: {
    height: 44,
    borderWidth: 1.5,
    borderColor: '#E4E4E7',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F9FAFB',
  },
  selectValTxt: { fontSize: 13, fontWeight: '600', color: Colors.gray900, flex: 1 },

  tabToggleRow: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: Radius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    gap: 6,
  },
  tabToggleBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: Radius.sm,
  },
  tabToggleBtnActive: { backgroundColor: Colors.primary },
  tabToggleTxt: { fontSize: 13, fontWeight: '600', color: Colors.gray600 },
  tabToggleTxtActive: { color: Colors.white, fontWeight: '700' },

  statusChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#F8FAFC',
  },
  statusChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  statusChipTxt: { fontSize: 10, fontWeight: '700', color: Colors.gray600 },
  statusChipTxtActive: { color: Colors.white },

  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  uploadBtnTxt: { fontSize: 12, fontWeight: '700', color: Colors.primary },

  chipList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  selectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  selectedPillTxt: { fontSize: 12, fontWeight: '600', color: Colors.primary },

  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  docName: { flex: 1, fontSize: 12, fontWeight: '600', color: Colors.gray900 },

  btnRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E4E4E7',
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnTxt: { fontSize: 14, fontWeight: '700', color: Colors.gray600 },
  createBtn: {
    flex: 2,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    backgroundColor: Colors.primary,
  },
  createBtnTxt: { fontSize: 14, fontWeight: '700', color: Colors.white },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxHeight: 460,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.lg,
    overflow: 'hidden',
    ...Shadow.lg,
  },
  modalCardHeader: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  modalCardHeaderTxt: { color: '#FFFFFF', fontWeight: '800', fontSize: 13, letterSpacing: 0.6 },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 12,
    marginBottom: 10,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#F9FAFB',
  },
  modalSearchInput: { flex: 1, fontSize: 13, color: Colors.gray900 },
  dropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dropdownRowActive: { backgroundColor: Colors.primary },
  dropdownRowTxt: { fontSize: 13, fontWeight: '600', color: Colors.gray700 },
  dropdownRowTxtActive: { color: '#FFFFFF', fontWeight: '700' },

  bottomOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  bottomCard: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  bottomHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  bottomTitle: { fontSize: 18, fontWeight: '800', color: Colors.gray900 },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.gray100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deptChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: Colors.white,
  },
  deptChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  deptChipTxt: { fontSize: 11, fontWeight: '600', color: Colors.gray600 },
  deptChipTxtActive: { color: Colors.white, fontWeight: '700' },
  devRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#F9FAFB',
  },
  devRowActive: { borderColor: Colors.primary, backgroundColor: '#EFF6FF' },
  devName: { fontSize: 13, fontWeight: '700', color: Colors.gray900 },
  devSub: { fontSize: 11, color: Colors.gray500, marginTop: 1 },
});
