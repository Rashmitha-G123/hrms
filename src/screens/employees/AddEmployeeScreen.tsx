import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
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
  Switch,
  Image,
} from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Colors, Typography, Spacing, Radius, Shadow } from '../../design-system/tokens';
import { AppTopHeader } from '../../design-system/components/AppTopHeader';
import { useAuth } from '../../context/AuthContext';
import {
  EmployeeUploadAsset,
  EmployeeUploadFiles,
  EmployeeStatusType,
  fetchEmployeeById,
  createEmployeeApi,
  updateEmployeeApi,
  checkEmployeeDuplicateApi,
  fetchOnboardingFieldsApi,
  fetchReportingManagersApi,
  fetchDepartmentsForEmployeeApi,
  fetchGradesApi,
  fetchShiftsApi,
  fetchCompanyRolesApi,
  fetchPermissionsCatalogApi,
  resolveEmployeeMediaUrl,
} from '../../services/employeeService';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const GENDERS = ['Male', 'Female', 'Other'];
const EMPLOYMENT_TYPES = ['Permanent', 'Probation', 'Contract', 'Intern', 'Part-time'];
const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const EDIT_STATUSES: EmployeeStatusType[] = [
  'active',
  'probation',
  'permanent',
  'contract',
  'notice period',
  'inactive',
  'resigned',
  'terminated',
  'draft',
];

const DOC_FIELDS: Array<{
  key: keyof Omit<EmployeeUploadFiles, 'profilePhoto' | 'educationCertificates'>;
  label: string;
}> = [
    { key: 'panCard', label: 'PAN Card' },
    { key: 'aadhaarCard', label: 'Aadhaar Card' },
    { key: 'bankPassbook', label: 'Bank Passbook / Cancelled Cheque' },
    { key: 'offerLetter', label: 'Offer Letter' },
    { key: 'experienceLetter', label: 'Experience Letter' },
    { key: 'proofOfAddress', label: 'Proof of Address' },
    { key: 'proofOfDOB', label: 'Proof of DOB' },
    { key: 'incomeTaxDeclaration', label: 'Income Tax Declaration' },
  ];

export default function AddEmployeeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; employeeData?: string }>();
  const { user, hasPermission, hasAnyPermission } = useAuth();

  const employeeIdParam = params.id ? String(params.id).trim() : '';
  const isEdit = Boolean(employeeIdParam);
  const originalEmpRef = useRef<any>(null);
  const permissionsTouchedRef = useRef(false);

  const canCheckOnboarding = hasPermission('employee.create');
  const canFetchDepts = hasPermission('department.view');
  const canFetchManagers = hasPermission('employee.view');
  const canFetchShifts = hasPermission('shift.view');
  const canFetchRoles = hasAnyPermission(['role.manage_custom', 'employee.create', 'employee.edit']);

  const [loadingInitial, setLoadingInitial] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [onboardingRules, setOnboardingRules] = useState<Record<string, any>>({});

  // Dropdown Options
  const [departments, setDepartments] = useState<any[]>([]);
  const [managers, setManagers] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [grades, setGrades] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [permissionsCatalog, setPermissionsCatalog] = useState<any[]>([]);

  // Picker Modals
  const [pickerModal, setPickerModal] = useState<
    null | 'role' | 'dept' | 'subdept' | 'manager' | 'shift' | 'grade' | 'status' | 'permissions'
  >(null);
  const [pickerSearch, setPickerSearch] = useState('');

  // Section 1: Account & Role
  const [name, setName] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sendSetupLink, setSendSetupLink] = useState(true);
  const [dashboardAccess, setDashboardAccess] = useState(true);
  const [roleKey, setRoleKey] = useState('employee');
  const [roleRefId, setRoleRefId] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [status, setStatus] = useState<string>('active');

  // Section 2: Personal Info
  const [gender, setGender] = useState('Male');
  const [dob, setDob] = useState('');
  const [maritalStatus, setMaritalStatus] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [currentAddress, setCurrentAddress] = useState('');
  const [permanentAddress, setPermanentAddress] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactNumber, setEmergencyContactNumber] = useState('');

  // Section 3: Employment Details
  const [dateOfJoining, setDateOfJoining] = useState(new Date().toISOString().slice(0, 10));
  const [departmentId, setDepartmentId] = useState('');
  const [departmentName, setDepartmentName] = useState('');
  const [subDepartmentList, setSubDepartmentList] = useState<Array<{ id?: string; name: string }>>([]);
  const [designationName, setDesignationName] = useState('');
  const [employmentType, setEmploymentType] = useState('Permanent');
  const [workLocation, setWorkLocation] = useState('');
  const [managerId, setManagerId] = useState('');
  const [managerName, setManagerName] = useState('');
  const [managerDept, setManagerDept] = useState('');
  const [shiftObj, setShiftObj] = useState<{
    id?: string;
    name: string;
    startTime: string;
    endTime: string;
  } | null>(null);
  const [weekOff, setWeekOff] = useState<string[]>(['Saturday', 'Sunday']);

  // Section 4: Salary, Bank & Statutory
  const [gradeId, setGradeId] = useState('');
  const [gradeName, setGradeName] = useState('');
  const [ctc, setCtc] = useState('');
  const [basicSalary, setBasicSalary] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [pfNumber, setPfNumber] = useState('');
  const [esiNumber, setEsiNumber] = useState('');

  // Section 5: Files & Existing Documents
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | undefined>(undefined);
  const [existingDocs, setExistingDocs] = useState<Record<string, any>>({});
  const [deletedDocuments, setDeletedDocuments] = useState<string[]>([]);
  const [uploadFiles, setUploadFiles] = useState<EmployeeUploadFiles>({});

  const resetForm = useCallback(() => {
    originalEmpRef.current = null;
    permissionsTouchedRef.current = false;
    setName('');
    setEmployeeCode('');
    setEmail('');
    setPassword('');
    setSendSetupLink(true);
    setDashboardAccess(true);
    setRoleKey('employee');
    setRoleRefId('');
    setSelectedPermissions([]);
    setStatus('active');
    setGender('Male');
    setDob('');
    setMaritalStatus('');
    setContactNumber('');
    setCurrentAddress('');
    setPermanentAddress('');
    setEmergencyContactName('');
    setEmergencyContactNumber('');
    setDateOfJoining(new Date().toISOString().slice(0, 10));
    setDepartmentId('');
    setDepartmentName('');
    setSubDepartmentList([]);
    setDesignationName('');
    setEmploymentType('Permanent');
    setWorkLocation('');
    setManagerId('');
    setManagerName('');
    setManagerDept('');
    setShiftObj(null);
    setWeekOff(['Saturday', 'Sunday']);
    setGradeId('');
    setGradeName('');
    setCtc('');
    setBasicSalary('');
    setBankName('');
    setAccountHolderName('');
    setAccountNumber('');
    setIfscCode('');
    setBranchName('');
    setPanNumber('');
    setAadhaarNumber('');
    setPfNumber('');
    setEsiNumber('');
    setExistingPhotoUrl(undefined);
    setExistingDocs({});
    setDeletedDocuments([]);
    setUploadFiles({});
    setFieldErrors({});
  }, []);

  const populateFromEmployee = useCallback((e: any) => {
    if (!e) return;
    originalEmpRef.current = e;
    permissionsTouchedRef.current = false;
    setPassword('');
    setDeletedDocuments([]);
    setUploadFiles({});
    setFieldErrors({});

    setName(e.name || e.employeePersonal?.fullName || '');
    setEmployeeCode(e.employeeId || e.employmentDetails?.employeeId || '');
    setEmail(e.email || e.employeePersonal?.emailAddress || '');
    setDashboardAccess(e.dashboardAccess !== false);
    setRoleKey(e.role || e.roleRef?.key || 'employee');
    setRoleRefId(e.roleRef?._id || '');
    setSelectedPermissions(
      Array.isArray(e.permissions) && e.permissions.length > 0
        ? e.permissions
        : Array.isArray(e.roleRef?.permissions)
          ? e.roleRef.permissions
          : []
    );
    setStatus(e.status || 'active');

    const ep = e.employeePersonal || {};
    setGender(ep.gender || 'Male');
    setDob(ep.dateOfBirth ? String(ep.dateOfBirth).slice(0, 10) : '');
    setMaritalStatus(ep.maritalStatus || '');
    setContactNumber(ep.contactNumber || '');
    setCurrentAddress(ep.currentAddress || '');
    setPermanentAddress(ep.permanentAddress || '');
    setEmergencyContactName(ep.emergencyContactName || '');
    setEmergencyContactNumber(ep.emergencyContactNumber || '');
    setExistingPhotoUrl(resolveEmployeeMediaUrl(ep.profilePhoto));
    setExistingDocs(ep);

    const ed = e.employmentDetails || {};
    setDateOfJoining(ed.dateOfJoining ? String(ed.dateOfJoining).slice(0, 10) : '');
    setDepartmentId(ed.department?.id || '');
    setDepartmentName(ed.department?.name || '');
    setSubDepartmentList(Array.isArray(ed.subDepartment) ? ed.subDepartment : []);
    setDesignationName(ed.designation?.name || '');
    setEmploymentType(ed.employmentType || 'Permanent');
    setWorkLocation(ed.workLocation || '');
    setManagerId(ed.reportingManager?.id || '');
    setManagerName(ed.reportingManager?.name || '');
    setManagerDept(ed.reportingManager?.department || '');
    if (ed.shift?.name) {
      setShiftObj({
        id: ed.shift.id,
        name: ed.shift.name,
        startTime: ed.shift.startTime,
        endTime: ed.shift.endTime,
      });
    } else {
      setShiftObj(null);
    }
    setWeekOff(Array.isArray(ed.weekOff) && ed.weekOff.length ? ed.weekOff : ['Saturday', 'Sunday']);

    const sd = e.salaryDetails || {};
    if (typeof sd.grade === 'object' && sd.grade !== null) {
      setGradeId(sd.grade.id || '');
      setGradeName(sd.grade.name || '');
    } else if (typeof sd.grade === 'string') {
      setGradeId('');
      setGradeName(sd.grade);
    } else {
      setGradeId('');
      setGradeName('');
    }
    setCtc(sd.ctc !== undefined && sd.ctc !== null ? String(sd.ctc) : '');
    setBasicSalary(sd.basicSalary !== undefined && sd.basicSalary !== null ? String(sd.basicSalary) : '');

    const bd = e.bankDetails || {};
    setBankName(bd.bankName || '');
    setAccountHolderName(bd.accountHolderName || '');
    setAccountNumber(bd.accountNumber || '');
    setIfscCode(bd.ifscCode || '');
    setBranchName(bd.branchName || '');

    const sc = e.statutoryCompliance || {};
    setPanNumber(sc.panNumber || '');
    setAadhaarNumber(sc.aadhaarNumber || '');
    setPfNumber(sc.pfNumber || '');
    setEsiNumber(sc.esiNumber || '');
  }, []);

  useEffect(() => {
    let mounted = true;
    const loadConfigs = async () => {
      const [rulesRes, deptsRes, mgrRes, shiftsRes, gradesRes, rolesRes, permsRes] =
        await Promise.all([
          canCheckOnboarding ? fetchOnboardingFieldsApi().catch(() => null) : null,
          canFetchDepts ? fetchDepartmentsForEmployeeApi(1, 1000).catch(() => null) : null,
          canFetchManagers ? fetchReportingManagersApi().catch(() => null) : null,
          canFetchShifts ? fetchShiftsApi(1000).catch(() => null) : null,
          fetchGradesApi().catch(() => []),
          canFetchRoles ? fetchCompanyRolesApi().catch(() => null) : null,
          fetchPermissionsCatalogApi().catch(() => null),
        ]);

      if (!mounted) return;
      if (rulesRes?.onboardingFields) setOnboardingRules(rulesRes.onboardingFields);
      if (deptsRes?.departments) setDepartments(deptsRes.departments);
      if (mgrRes?.employees) setManagers(mgrRes.employees);
      if (shiftsRes?.shifts) {
        setShifts(shiftsRes.shifts);
        if (!isEdit) {
          const def = shiftsRes.shifts.find((s) => s.isDefault) || shiftsRes.shifts[0];
          if (def) {
            setShiftObj((prev) =>
              prev || { id: def._id, name: def.name, startTime: def.startTime, endTime: def.endTime }
            );
          }
        }
      }
      if (Array.isArray(gradesRes)) setGrades(gradesRes);
      if (rolesRes?.roles) setRoles(rolesRes.roles);
      if (permsRes?.permissions) setPermissionsCatalog(permsRes.permissions);
    };
    loadConfigs();
    return () => {
      mounted = false;
    };
  }, [isEdit, canCheckOnboarding, canFetchDepts, canFetchManagers, canFetchShifts, canFetchRoles]);

  useFocusEffect(
    useCallback(() => {
      if (!employeeIdParam) {
        resetForm();
        return;
      }

      let active = true;
      let hasInstantData = false;
      if (params.employeeData && params.employeeData.trim() !== '') {
        try {
          const parsed = JSON.parse(params.employeeData);
          populateFromEmployee(parsed);
          hasInstantData = true;
        } catch {
          // ignore JSON parse errors
        }
      }

      if (!hasInstantData) setLoadingInitial(true);
      fetchEmployeeById(employeeIdParam)
        .then((res: any) => {
          if (!active) return;
          const emp = res?.employee || res?.user || res?.data;
          if (emp) {
            populateFromEmployee(emp);
          }
        })
        .catch((err: any) => {
          if (active && !hasInstantData) {
            Alert.alert('Error', err?.message || 'Failed to load employee details.');
          }
        })
        .finally(() => {
          if (active) setLoadingInitial(false);
        });

      return () => {
        active = false;
      };
    }, [employeeIdParam, params.employeeData, populateFromEmployee, resetForm])
  );

  const isMandatory = (fieldKey: string) => {
    const rule = onboardingRules?.[fieldKey];
    return rule?.status === 'mandatory' || rule?.required === true;
  };

  const handleDuplicateCheck = async (field: 'email' | 'employeeId', value: string) => {
    const val = value.trim();
    if (!val) return;
    try {
      const res = await checkEmployeeDuplicateApi({
        [field]: val,
        excludeId: isEdit ? employeeIdParam : undefined,
      });
      if (res.exists) {
        setFieldErrors((prev) => ({
          ...prev,
          [field]: res.message || `${field === 'email' ? 'Email' : 'Employee ID'} already exists`,
        }));
      } else {
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next[field];
          return next;
        });
      }
    } catch {
      // Ignore transient validation error
    }
  };

  const pickProfilePhoto = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      if (asset.fileSize && asset.fileSize > MAX_FILE_BYTES) {
        Alert.alert('File Too Large', 'Profile photo must be 5 MB or smaller.');
        return;
      }
      setUploadFiles((prev) => ({
        ...prev,
        profilePhoto: {
          uri: asset.uri,
          name: asset.fileName || `profilePhoto-${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
          file: (asset as any).file,
          size: asset.fileSize,
        },
      }));
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to pick profile photo.');
    }
  };

  const pickDocumentField = async (
    field: keyof Omit<EmployeeUploadFiles, 'profilePhoto' | 'educationCertificates'> | 'educationCertificates'
  ) => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*', '*/*'],
        multiple: field === 'educationCertificates',
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      for (const a of res.assets) {
        if (a.size && a.size > MAX_FILE_BYTES) {
          Alert.alert('File Too Large', `${a.name} exceeds 5 MB limit.`);
          return;
        }
      }
      if (field === 'educationCertificates') {
        const mapped: EmployeeUploadAsset[] = res.assets.slice(0, 5).map((a, idx) => ({
          uri: a.uri,
          name: a.name || `edu-${Date.now()}-${idx}.pdf`,
          type: a.mimeType || 'application/octet-stream',
          file: (a as any).file,
          size: a.size,
        }));
        setUploadFiles((prev) => ({
          ...prev,
          educationCertificates: [...(prev.educationCertificates || []), ...mapped].slice(0, 5),
        }));
      } else {
        const a = res.assets[0];
        setUploadFiles((prev) => ({
          ...prev,
          [field]: {
            uri: a.uri,
            name: a.name || `${field}-${Date.now()}`,
            type: a.mimeType || 'application/octet-stream',
            file: (a as any).file,
            size: a.size,
          },
        }));
        setDeletedDocuments((prev) => prev.filter((d) => d !== field));
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to select document.');
    }
  };

  const handleCancel = () => {
    resetForm();
    router.replace('/(tabs)/employees' as any);
  };

  const handleSubmit = async (asDraft = false) => {
    const errors: Record<string, string> = {};
    if (!name.trim()) errors.name = 'Employee name is required';
    if (!asDraft && !employeeCode.trim()) errors.employeeId = 'Employee ID is required';
    if (!asDraft && isMandatory('email') && !email.trim()) errors.email = 'Email is required';
    if (fieldErrors.email) errors.email = fieldErrors.email;
    if (fieldErrors.employeeId) errors.employeeId = fieldErrors.employeeId;

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      Alert.alert('Validation Error', Object.values(errors)[0]);
      return;
    }

    setSubmitting(true);
    try {
      const orig = originalEmpRef.current || {};
      const origPersonal = orig.employeePersonal || {};
      const origEmployment = orig.employmentDetails || {};
      const origSalary = orig.salaryDetails || {};
      const origBank = orig.bankDetails || {};
      const origStatutory = orig.statutoryCompliance || {};

      const nextPersonal: Record<string, any> = {
        ...origPersonal,
        fullName: name.trim(),
        gender,
        ...(dob.trim() ? { dateOfBirth: dob.trim() } : {}),
        ...(maritalStatus.trim() ? { maritalStatus: maritalStatus.trim() } : {}),
        ...(contactNumber.trim() ? { contactNumber: contactNumber.trim() } : {}),
        ...(email.trim() ? { emailAddress: email.trim() } : {}),
        ...(currentAddress.trim() ? { currentAddress: currentAddress.trim() } : {}),
        ...(permanentAddress.trim() ? { permanentAddress: permanentAddress.trim() } : {}),
        ...(emergencyContactName.trim()
          ? { emergencyContactName: emergencyContactName.trim() }
          : {}),
        ...(emergencyContactNumber.trim()
          ? { emergencyContactNumber: emergencyContactNumber.trim() }
          : {}),
      };

      const nextEmployment: Record<string, any> = {
        ...origEmployment,
        ...(employeeCode.trim() ? { employeeId: employeeCode.trim() } : {}),
        ...(dateOfJoining.trim() ? { dateOfJoining: dateOfJoining.trim() } : {}),
        ...(departmentName.trim()
          ? { department: { ...(departmentId ? { id: departmentId } : {}), name: departmentName.trim() } }
          : {}),
        ...(subDepartmentList.length > 0 ? { subDepartment: subDepartmentList } : {}),
        ...(designationName.trim() ? { designation: { name: designationName.trim() } } : {}),
        employmentType,
        ...(workLocation.trim() ? { workLocation: workLocation.trim() } : {}),
        ...(managerId
          ? { reportingManager: { id: managerId, name: managerName, department: managerDept } }
          : {}),
        ...(shiftObj ? { shift: shiftObj } : {}),
        weekOff,
      };

      const nextSalary: Record<string, any> = {
        ...origSalary,
        ...(gradeName.trim()
          ? { grade: gradeId ? { id: gradeId, name: gradeName } : gradeName }
          : {}),
        ...(ctc.trim() ? { ctc: Number(ctc) } : {}),
        ...(basicSalary.trim() ? { basicSalary: Number(basicSalary) } : {}),
      };

      const nextBank: Record<string, any> = {
        ...origBank,
        ...(bankName.trim() ? { bankName: bankName.trim() } : {}),
        ...(accountHolderName.trim() ? { accountHolderName: accountHolderName.trim() } : {}),
        ...(accountNumber.trim() ? { accountNumber: accountNumber.trim() } : {}),
        ...(ifscCode.trim() ? { ifscCode: ifscCode.trim().toUpperCase() } : {}),
        ...(branchName.trim() ? { branchName: branchName.trim() } : {}),
      };

      const nextStatutory: Record<string, any> = {
        ...origStatutory,
        ...(panNumber.trim() ? { panNumber: panNumber.trim().toUpperCase() } : {}),
        ...(aadhaarNumber.trim() ? { aadhaarNumber: aadhaarNumber.trim() } : {}),
        ...(pfNumber.trim() ? { pfNumber: pfNumber.trim() } : {}),
        ...(esiNumber.trim() ? { esiNumber: esiNumber.trim() } : {}),
      };

      const payload: Record<string, any> = {
        name: name.trim(),
        employeeId: employeeCode.trim() || orig.employeeId || undefined,
        email: email.trim() || orig.email || undefined,
        role: roleKey || 'employee',
        ...(roleRefId ? { roleRef: roleRefId } : {}),
        ...((!isEdit || permissionsTouchedRef.current || selectedPermissions.length > 0)
          ? { permissions: selectedPermissions }
          : {}),
        status: asDraft ? 'draft' : status,
        dashboardAccess,
        ...(!isEdit ? { isDraft: asDraft, sendSetupLink: !asDraft && sendSetupLink } : {}),
        ...(password.trim() ? { password: password.trim() } : {}),
        ...(isEdit && deletedDocuments.length > 0 ? { deletedDocuments } : {}),
        employeePersonal: nextPersonal,
        employmentDetails: nextEmployment,
        ...(Object.keys(nextSalary).length > 0 ? { salaryDetails: nextSalary } : {}),
        ...(Object.keys(nextBank).length > 0 ? { bankDetails: nextBank } : {}),
        ...(Object.keys(nextStatutory).length > 0 ? { statutoryCompliance: nextStatutory } : {}),
      };

      if (isEdit) {
        await updateEmployeeApi(employeeIdParam, payload, uploadFiles);
        router.replace('/(tabs)/employees' as any);
        Alert.alert('Updated', 'Employee updated successfully.');
      } else {
        await createEmployeeApi(payload, uploadFiles);
        resetForm();
        router.replace('/(tabs)/employees' as any);
        Alert.alert(
          'Success',
          asDraft ? 'Employee draft saved.' : 'Employee onboarded successfully.'
        );
      }
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Unable to save employee.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedDeptObj = useMemo(
    () => departments.find((d) => d._id === departmentId || d.name === departmentName),
    [departments, departmentId, departmentName]
  );

  const groupedPermissions = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return permissionsCatalog.filter(
      (p) =>
        !q ||
        (p.key || '').toLowerCase().includes(q) ||
        (p.label || '').toLowerCase().includes(q) ||
        (p.module || '').toLowerCase().includes(q)
    );
  }, [permissionsCatalog, pickerSearch]);

  const photoPreviewUri = uploadFiles.profilePhoto?.uri || existingPhotoUrl;

  return (
    <View style={s.root}>
      <AppTopHeader user={user} showBack onBack={handleCancel} />

      <View style={s.pageTitleHeader}>
        <Text style={s.headerTitle}>{isEdit ? 'Edit Employee' : 'Add Employee'}</Text>
      </View>

      {loadingInitial ? (
        <View style={s.loadingBox}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={s.loadingTxt}>Loading employee record...</Text>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={s.scroll}
            contentContainerStyle={s.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Photo Avatar Card */}
            <View style={[s.photoCard, Shadow.sm]}>
              <TouchableOpacity style={s.photoCircle} onPress={pickProfilePhoto} activeOpacity={0.85}>
                {photoPreviewUri ? (
                  <Image source={{ uri: photoPreviewUri }} style={s.photoImg} />
                ) : (
                  <Ionicons name="camera-outline" size={26} color={Colors.primary} />
                )}
              </TouchableOpacity>
              <View style={{ flex: 1 }}>
                <Text style={s.photoTitle}>Profile Photograph</Text>
                <Text style={s.photoSub}>Optional (JPEG/PNG/WebP up to 5 MB)</Text>
                <TouchableOpacity style={s.photoBtn} onPress={pickProfilePhoto}>
                  <Ionicons name="image-outline" size={14} color={Colors.primary} />
                  <Text style={s.photoBtnTxt}>
                    {photoPreviewUri ? 'Change Photo' : 'Upload Photo'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Section 1: Account & Access */}
            <View style={[s.sectionCard, Shadow.sm]}>
              <Text style={s.sectionTitle}>Account & Access</Text>

              <Text style={s.label}>Full Name *</Text>
              <TextInput
                style={[s.input, fieldErrors.name && s.inputErr]}
                placeholder="e.g., Asha Nair"
                placeholderTextColor={Colors.gray400}
                value={name}
                onChangeText={setName}
              />
              {fieldErrors.name ? <Text style={s.errTxt}>{fieldErrors.name}</Text> : null}

              <Text style={s.label}>Employee ID *</Text>
              <TextInput
                style={[s.input, fieldErrors.employeeId && s.inputErr]}
                placeholder="e.g., EMP105"
                placeholderTextColor={Colors.gray400}
                value={employeeCode}
                onChangeText={setEmployeeCode}
                onBlur={() => handleDuplicateCheck('employeeId', employeeCode)}
              />
              {fieldErrors.employeeId ? <Text style={s.errTxt}>{fieldErrors.employeeId}</Text> : null}

              <Text style={s.label}>
                Work Email {isMandatory('email') ? '*' : ''}
              </Text>
              <TextInput
                style={[s.input, fieldErrors.email && s.inputErr]}
                placeholder="asha.nair@company.com"
                placeholderTextColor={Colors.gray400}
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
                onBlur={() => handleDuplicateCheck('email', email)}
              />
              {fieldErrors.email ? <Text style={s.errTxt}>{fieldErrors.email}</Text> : null}

              <Text style={s.label}>Role</Text>
              <TouchableOpacity
                style={s.selectBtn}
                onPress={() => {
                  setPickerSearch('');
                  setPickerModal('role');
                }}
              >
                <Text style={s.selectTxt}>{roleKey || 'Select role'}</Text>
                <Ionicons name="chevron-down" size={16} color={Colors.gray500} />
              </TouchableOpacity>

              <Text style={s.label}>Custom Permissions ({selectedPermissions.length} selected)</Text>
              <TouchableOpacity
                style={s.selectBtn}
                onPress={() => {
                  setPickerSearch('');
                  setPickerModal('permissions');
                }}
              >
                <Text style={s.selectTxt} numberOfLines={1}>
                  {selectedPermissions.length > 0
                    ? `${selectedPermissions.length} permission(s) enabled`
                    : 'Tap to configure permissions'}
                </Text>
                <Ionicons name="shield-checkmark-outline" size={16} color={Colors.primary} />
              </TouchableOpacity>

              <Text style={s.label}>Status</Text>
              <TouchableOpacity
                style={s.selectBtn}
                onPress={() => setPickerModal('status')}
              >
                <Text style={s.selectTxt}>{status.toUpperCase()}</Text>
                <Ionicons name="chevron-down" size={16} color={Colors.gray500} />
              </TouchableOpacity>

              <View style={s.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.switchLabel}>Dashboard Access</Text>
                  <Text style={s.switchSub}>Allow employee login to HRMS workspace</Text>
                </View>
                <Switch
                  value={dashboardAccess}
                  onValueChange={setDashboardAccess}
                  trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                  thumbColor={dashboardAccess ? Colors.primary : '#F8FAFC'}
                />
              </View>

              {!isEdit && (
                <View style={s.switchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.switchLabel}>Send Password Setup Link</Text>
                    <Text style={s.switchSub}>Email onboarding link so employee sets password</Text>
                  </View>
                  <Switch
                    value={sendSetupLink}
                    onValueChange={setSendSetupLink}
                    trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                    thumbColor={sendSetupLink ? Colors.primary : '#F8FAFC'}
                  />
                </View>
              )}

              {(!isEdit && !sendSetupLink) || isEdit ? (
                <>
                  <Text style={s.label}>
                    {isEdit ? 'Reset Password (optional)' : 'Initial Password (optional)'}
                  </Text>
                  <TextInput
                    style={s.input}
                    placeholder="Leave blank to skip"
                    placeholderTextColor={Colors.gray400}
                    secureTextEntry
                    value={password}
                    onChangeText={setPassword}
                  />
                </>
              ) : null}
            </View>

            {/* Section 2: Personal Details */}
            <View style={[s.sectionCard, Shadow.sm]}>
              <Text style={s.sectionTitle}>Personal Details</Text>

              <Text style={s.label}>Gender</Text>
              <View style={s.chipRow}>
                {GENDERS.map((g) => (
                  <TouchableOpacity
                    key={g}
                    style={[s.chip, gender === g && s.chipActive]}
                    onPress={() => setGender(g)}
                  >
                    <Text style={[s.chipTxt, gender === g && s.chipTxtActive]}>{g}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={s.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Date of Birth</Text>
                  <TextInput
                    style={s.input}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={Colors.gray400}
                    value={dob}
                    onChangeText={setDob}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Marital Status</Text>
                  <TextInput
                    style={s.input}
                    placeholder="Single / Married"
                    placeholderTextColor={Colors.gray400}
                    value={maritalStatus}
                    onChangeText={setMaritalStatus}
                  />
                </View>
              </View>

              <Text style={s.label}>Contact Number</Text>
              <TextInput
                style={s.input}
                placeholder="e.g., 9876543210"
                placeholderTextColor={Colors.gray400}
                keyboardType="phone-pad"
                value={contactNumber}
                onChangeText={setContactNumber}
              />

              <View style={s.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Emergency Contact</Text>
                  <TextInput
                    style={s.input}
                    placeholder="Contact name"
                    placeholderTextColor={Colors.gray400}
                    value={emergencyContactName}
                    onChangeText={setEmergencyContactName}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Emergency Phone</Text>
                  <TextInput
                    style={s.input}
                    placeholder="Phone"
                    placeholderTextColor={Colors.gray400}
                    keyboardType="phone-pad"
                    value={emergencyContactNumber}
                    onChangeText={setEmergencyContactNumber}
                  />
                </View>
              </View>

              <Text style={s.label}>Current Address</Text>
              <TextInput
                style={[s.input, s.textArea]}
                placeholder="Street, city, state..."
                placeholderTextColor={Colors.gray400}
                multiline
                value={currentAddress}
                onChangeText={setCurrentAddress}
              />

              <Text style={s.label}>Permanent Address</Text>
              <TextInput
                style={[s.input, s.textArea]}
                placeholder="Permanent residential address..."
                placeholderTextColor={Colors.gray400}
                multiline
                value={permanentAddress}
                onChangeText={setPermanentAddress}
              />
            </View>

            {/* Section 3: Employment Details */}
            <View style={[s.sectionCard, Shadow.sm]}>
              <Text style={s.sectionTitle}>Employment Details</Text>

              <View style={s.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Date of Joining</Text>
                  <TextInput
                    style={s.input}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={Colors.gray400}
                    value={dateOfJoining}
                    onChangeText={setDateOfJoining}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Work Location</Text>
                  <TextInput
                    style={s.input}
                    placeholder="Bengaluru / Hybrid"
                    placeholderTextColor={Colors.gray400}
                    value={workLocation}
                    onChangeText={setWorkLocation}
                  />
                </View>
              </View>

              <Text style={s.label}>Department</Text>
              {departments.length > 0 ? (
                <TouchableOpacity
                  style={s.selectBtn}
                  onPress={() => {
                    setPickerSearch('');
                    setPickerModal('dept');
                  }}
                >
                  <Text style={s.selectTxt}>{departmentName || 'Select department'}</Text>
                  <Ionicons name="chevron-down" size={16} color={Colors.gray500} />
                </TouchableOpacity>
              ) : (
                <TextInput
                  style={s.input}
                  placeholder="e.g., Engineering"
                  placeholderTextColor={Colors.gray400}
                  value={departmentName}
                  onChangeText={setDepartmentName}
                />
              )}

              {selectedDeptObj?.subDepartments?.length > 0 && (
                <>
                  <Text style={s.label}>Sub-Department</Text>
                  <TouchableOpacity
                    style={s.selectBtn}
                    onPress={() => setPickerModal('subdept')}
                  >
                    <Text style={s.selectTxt}>
                      {subDepartmentList.map((sd) => sd.name).join(', ') || 'Select sub-department'}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color={Colors.gray500} />
                  </TouchableOpacity>
                </>
              )}

              <Text style={s.label}>Designation</Text>
              <TextInput
                style={s.input}
                placeholder="e.g., Software Engineer"
                placeholderTextColor={Colors.gray400}
                value={designationName}
                onChangeText={setDesignationName}
              />

              <Text style={s.label}>Employment Type</Text>
              <View style={s.chipRow}>
                {EMPLOYMENT_TYPES.map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[s.chip, employmentType === t && s.chipActive]}
                    onPress={() => setEmploymentType(t)}
                  >
                    <Text style={[s.chipTxt, employmentType === t && s.chipTxtActive]}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={s.label}>Reporting Manager</Text>
              <TouchableOpacity
                style={s.selectBtn}
                onPress={() => {
                  setPickerSearch('');
                  setPickerModal('manager');
                }}
              >
                <Text style={s.selectTxt}>{managerName || 'Select reporting manager'}</Text>
                <Ionicons name="chevron-down" size={16} color={Colors.gray500} />
              </TouchableOpacity>

              <Text style={s.label}>Work Shift</Text>
              <TouchableOpacity
                style={s.selectBtn}
                onPress={() => {
                  setPickerSearch('');
                  setPickerModal('shift');
                }}
              >
                <Text style={s.selectTxt}>
                  {shiftObj
                    ? `${shiftObj.name} (${shiftObj.startTime} - ${shiftObj.endTime})`
                    : 'Select shift'}
                </Text>
                <Ionicons name="chevron-down" size={16} color={Colors.gray500} />
              </TouchableOpacity>

              <Text style={s.label}>Week Off Days</Text>
              <View style={s.chipRow}>
                {WEEK_DAYS.map((day) => {
                  const active = weekOff.includes(day);
                  return (
                    <TouchableOpacity
                      key={day}
                      style={[s.chip, active && s.chipActive]}
                      onPress={() =>
                        setWeekOff((prev) =>
                          prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
                        )
                      }
                    >
                      <Text style={[s.chipTxt, active && s.chipTxtActive]}>
                        {day.slice(0, 3)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Section 4: Salary, Bank & Statutory */}
            <View style={[s.sectionCard, Shadow.sm]}>
              <Text style={s.sectionTitle}>Salary, Bank & Statutory</Text>

              {grades.length > 0 && (
                <>
                  <Text style={s.label}>Salary Grade</Text>
                  <TouchableOpacity
                    style={s.selectBtn}
                    onPress={() => setPickerModal('grade')}
                  >
                    <Text style={s.selectTxt}>{gradeName || 'Select salary grade'}</Text>
                    <Ionicons name="chevron-down" size={16} color={Colors.gray500} />
                  </TouchableOpacity>
                </>
              )}

              <View style={s.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Annual CTC</Text>
                  <TextInput
                    style={s.input}
                    placeholder="e.g., 600000"
                    placeholderTextColor={Colors.gray400}
                    keyboardType="numeric"
                    value={ctc}
                    onChangeText={setCtc}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Basic Salary</Text>
                  <TextInput
                    style={s.input}
                    placeholder="Monthly basic"
                    placeholderTextColor={Colors.gray400}
                    keyboardType="numeric"
                    value={basicSalary}
                    onChangeText={setBasicSalary}
                  />
                </View>
              </View>

              <View style={s.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Bank Name</Text>
                  <TextInput
                    style={s.input}
                    placeholder="e.g., HDFC Bank"
                    placeholderTextColor={Colors.gray400}
                    value={bankName}
                    onChangeText={setBankName}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>IFSC Code</Text>
                  <TextInput
                    style={s.input}
                    placeholder="HDFC0001234"
                    placeholderTextColor={Colors.gray400}
                    autoCapitalize="characters"
                    value={ifscCode}
                    onChangeText={setIfscCode}
                  />
                </View>
              </View>

              <Text style={s.label}>Account Holder Name</Text>
              <TextInput
                style={s.input}
                placeholder="Name as in bank passbook"
                placeholderTextColor={Colors.gray400}
                value={accountHolderName}
                onChangeText={setAccountHolderName}
              />

              <View style={s.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Account Number</Text>
                  <TextInput
                    style={s.input}
                    placeholder="Account number"
                    placeholderTextColor={Colors.gray400}
                    keyboardType="numeric"
                    value={accountNumber}
                    onChangeText={setAccountNumber}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Branch</Text>
                  <TextInput
                    style={s.input}
                    placeholder="Branch name"
                    placeholderTextColor={Colors.gray400}
                    value={branchName}
                    onChangeText={setBranchName}
                  />
                </View>
              </View>

              <View style={s.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>PAN Number</Text>
                  <TextInput
                    style={s.input}
                    placeholder="ABCDE1234F"
                    placeholderTextColor={Colors.gray400}
                    autoCapitalize="characters"
                    value={panNumber}
                    onChangeText={setPanNumber}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>Aadhaar Number</Text>
                  <TextInput
                    style={s.input}
                    placeholder="12-digit Aadhaar"
                    placeholderTextColor={Colors.gray400}
                    keyboardType="numeric"
                    value={aadhaarNumber}
                    onChangeText={setAadhaarNumber}
                  />
                </View>
              </View>

              <View style={s.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>PF / UAN Number</Text>
                  <TextInput
                    style={s.input}
                    placeholder="PF / UAN"
                    placeholderTextColor={Colors.gray400}
                    value={pfNumber}
                    onChangeText={setPfNumber}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>ESI Number</Text>
                  <TextInput
                    style={s.input}
                    placeholder="ESI number"
                    placeholderTextColor={Colors.gray400}
                    value={esiNumber}
                    onChangeText={setEsiNumber}
                  />
                </View>
              </View>
            </View>

            {/* Section 5: Documents */}
            <View style={[s.sectionCard, Shadow.sm]}>
              <Text style={s.sectionTitle}>KYC & Onboarding Documents (Max 5 MB each)</Text>
              <View style={{ gap: 8 }}>
                {DOC_FIELDS.map(({ key, label }) => {
                  const picked = uploadFiles[key];
                  const existingVal = existingDocs?.[key];
                  const isMarkedDeleted = deletedDocuments.includes(key);
                  return (
                    <View key={key} style={s.docRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.docLabel}>{label}</Text>
                        <Text style={s.docSub} numberOfLines={1}>
                          {picked
                            ? picked.name
                            : existingVal && !isMarkedDeleted
                              ? 'Uploaded on file'
                              : isMarkedDeleted
                                ? 'Marked for deletion'
                                : 'Not attached'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={s.docPickBtn}
                        onPress={() => pickDocumentField(key)}
                      >
                        <Text style={s.docPickTxt}>{picked ? 'Replace' : 'Upload'}</Text>
                      </TouchableOpacity>
                      {(picked || (existingVal && !isMarkedDeleted)) && (
                        <TouchableOpacity
                          style={s.docRemoveBtn}
                          onPress={() => {
                            if (picked) {
                              setUploadFiles((p) => ({ ...p, [key]: null }));
                            } else {
                              setDeletedDocuments((p) => [...p, key]);
                            }
                          }}
                        >
                          <Ionicons name="trash-outline" size={14} color="#DC2626" />
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}

                {/* Education Certificates (up to 5) */}
                <View style={s.docRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.docLabel}>Education Certificates (max 5)</Text>
                    <Text style={s.docSub}>
                      {(uploadFiles.educationCertificates?.length || 0) > 0
                        ? `${uploadFiles.educationCertificates?.length} file(s) staged`
                        : `${existingDocs?.educationCertificates?.length || 0} existing file(s)`}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={s.docPickBtn}
                    onPress={() => pickDocumentField('educationCertificates')}
                  >
                    <Text style={s.docPickTxt}>Add Files</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* Footer Action Buttons */}
            <View style={s.actionsRow}>
              <TouchableOpacity
                style={s.cancelBtn}
                onPress={handleCancel}
                disabled={submitting}
              >
                <Text style={s.cancelBtnTxt}>Cancel</Text>
              </TouchableOpacity>

              {!isEdit && (
                <TouchableOpacity
                  style={s.draftBtn}
                  onPress={() => handleSubmit(true)}
                  disabled={submitting}
                >
                  <Text style={s.draftBtnTxt}>Draft</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[s.submitBtn, submitting && { opacity: 0.7 }]}
                onPress={() => handleSubmit(false)}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={s.submitBtnTxt}>
                    {isEdit ? 'Update Employee' : 'Save Employee'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>

            <View style={{ height: 110 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* Shared Picker Modal */}
      <Modal
        visible={pickerModal !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerModal(null)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>
                {pickerModal === 'role'
                  ? 'Select Role'
                  : pickerModal === 'dept'
                    ? 'Select Department'
                    : pickerModal === 'subdept'
                      ? 'Select Sub-Department'
                      : pickerModal === 'manager'
                        ? 'Select Reporting Manager'
                        : pickerModal === 'shift'
                          ? 'Select Work Shift'
                          : pickerModal === 'grade'
                            ? 'Select Salary Grade'
                            : pickerModal === 'status'
                              ? 'Select Status'
                              : 'Configure Permissions'}
              </Text>
              <TouchableOpacity onPress={() => setPickerModal(null)} style={s.modalClose}>
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            {(pickerModal === 'manager' || pickerModal === 'permissions') && (
              <TextInput
                style={[s.input, { marginBottom: 10 }]}
                placeholder="Search..."
                placeholderTextColor={Colors.gray400}
                value={pickerSearch}
                onChangeText={setPickerSearch}
              />
            )}

            <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
              {pickerModal === 'role' && (
                <View style={{ gap: 8 }}>
                  {[
                    ...roles,
                    ...(roles.length === 0
                      ? [
                        { _id: '', name: 'Employee', key: 'employee', permissions: [] },
                        { _id: '', name: 'Manager', key: 'manager', permissions: [] },
                        { _id: '', name: 'HR', key: 'hr', permissions: [] },
                        { _id: '', name: 'Admin', key: 'admin', permissions: [] },
                      ]
                      : []),
                  ].map((r, i) => {
                    const key = r.key || r.name?.toLowerCase() || 'employee';
                    const active = roleKey === key || (r._id && roleRefId === r._id);
                    return (
                      <TouchableOpacity
                        key={`${key}-${i}`}
                        style={[s.optionRow, active && s.optionRowActive]}
                        onPress={() => {
                          setRoleKey(key);
                          setRoleRefId(r._id || '');
                          if (Array.isArray(r.permissions) && r.permissions.length > 0) {
                            permissionsTouchedRef.current = true;
                            setSelectedPermissions(r.permissions);
                          }
                          setPickerModal(null);
                        }}
                      >
                        <Text style={s.optionTitle}>{r.name}</Text>
                        {active && <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {pickerModal === 'dept' && (
                <View style={{ gap: 8 }}>
                  {departments.map((d) => {
                    const active = departmentName === d.name;
                    return (
                      <TouchableOpacity
                        key={d._id}
                        style={[s.optionRow, active && s.optionRowActive]}
                        onPress={() => {
                          setDepartmentId(d._id);
                          setDepartmentName(d.name);
                          setSubDepartmentList([]);
                          setPickerModal(null);
                        }}
                      >
                        <Text style={s.optionTitle}>{d.name}</Text>
                        {active && <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {pickerModal === 'subdept' && (
                <View style={{ gap: 8 }}>
                  {(selectedDeptObj?.subDepartments || []).map((sd: any, idx: number) => {
                    const sdId = sd._id || sd.id;
                    const active = subDepartmentList.some((x) => x.name === sd.name);
                    return (
                      <TouchableOpacity
                        key={sdId || idx}
                        style={[s.optionRow, active && s.optionRowActive]}
                        onPress={() => {
                          setSubDepartmentList((prev) =>
                            active
                              ? prev.filter((x) => x.name !== sd.name)
                              : [...prev, { ...(sdId ? { id: sdId } : {}), name: sd.name }]
                          );
                        }}
                      >
                        <Text style={s.optionTitle}>{sd.name}</Text>
                        {active && <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {pickerModal === 'manager' && (
                <View style={{ gap: 8 }}>
                  {managers
                    .filter(
                      (m) =>
                        !pickerSearch.trim() ||
                        (m.name || '').toLowerCase().includes(pickerSearch.trim().toLowerCase())
                    )
                    .map((m) => {
                      const active = managerId === m._id;
                      const deptStr =
                        typeof m.department === 'object' ? m.department?.name : m.department || '';
                      return (
                        <TouchableOpacity
                          key={m._id}
                          style={[s.optionRow, active && s.optionRowActive]}
                          onPress={() => {
                            setManagerId(m._id);
                            setManagerName(m.name);
                            setManagerDept(deptStr || '');
                            setPickerModal(null);
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={s.optionTitle}>{m.name}</Text>
                            <Text style={s.optionSub}>{deptStr || m.email}</Text>
                          </View>
                          {active && (
                            <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />
                          )}
                        </TouchableOpacity>
                      );
                    })}
                </View>
              )}

              {pickerModal === 'shift' && (
                <View style={{ gap: 8 }}>
                  {shifts.map((sh) => {
                    const active = shiftObj?.id === sh._id || shiftObj?.name === sh.name;
                    return (
                      <TouchableOpacity
                        key={sh._id}
                        style={[s.optionRow, active && s.optionRowActive]}
                        onPress={() => {
                          setShiftObj({
                            id: sh._id,
                            name: sh.name,
                            startTime: sh.startTime,
                            endTime: sh.endTime,
                          });
                          setPickerModal(null);
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={s.optionTitle}>{sh.name}</Text>
                          <Text style={s.optionSub}>
                            {sh.startTime} - {sh.endTime}
                          </Text>
                        </View>
                        {active && (
                          <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {pickerModal === 'grade' && (
                <View style={{ gap: 8 }}>
                  {grades.map((g) => {
                    const label = g.grade || g.name || 'Grade';
                    const active = gradeId === g._id || gradeName === label;
                    return (
                      <TouchableOpacity
                        key={g._id}
                        style={[s.optionRow, active && s.optionRowActive]}
                        onPress={() => {
                          setGradeId(g._id);
                          setGradeName(label);
                          setPickerModal(null);
                        }}
                      >
                        <Text style={s.optionTitle}>{label}</Text>
                        {active && <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {pickerModal === 'status' && (
                <View style={{ gap: 8 }}>
                  {EDIT_STATUSES.map((st) => {
                    const active = status === st;
                    return (
                      <TouchableOpacity
                        key={st}
                        style={[s.optionRow, active && s.optionRowActive]}
                        onPress={() => {
                          setStatus(st);
                          setPickerModal(null);
                        }}
                      >
                        <Text style={s.optionTitle}>{st.toUpperCase()}</Text>
                        {active && <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {pickerModal === 'permissions' && (
                <View style={{ gap: 8 }}>
                  {groupedPermissions.length === 0 ? (
                    <Text style={s.optionSub}>No permissions catalog returned.</Text>
                  ) : (
                    groupedPermissions.map((perm) => {
                      const active = selectedPermissions.includes(perm.key);
                      return (
                        <TouchableOpacity
                          key={perm.key}
                          style={[s.optionRow, active && s.optionRowActive]}
                          onPress={() => {
                            permissionsTouchedRef.current = true;
                            setSelectedPermissions((prev) =>
                              active ? prev.filter((k) => k !== perm.key) : [...prev, perm.key]
                            );
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={s.optionTitle}>{perm.label || perm.key}</Text>
                            <Text style={s.optionSub}>
                              {perm.module ? `${perm.module} • ` : ''}
                              {perm.key}
                            </Text>
                          </View>
                          <Ionicons
                            name={active ? 'checkbox' : 'square-outline'}
                            size={20}
                            color={active ? Colors.primary : Colors.gray400}
                          />
                        </TouchableOpacity>
                      );
                    })
                  )}
                </View>
              )}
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
    paddingHorizontal: Spacing[4],
    paddingTop: 10,
    paddingBottom: 6,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.gray900,
    letterSpacing: -0.3,
  },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingTxt: { fontSize: 13, color: Colors.gray500, fontWeight: '500' },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 10, gap: 12 },

  photoCard: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: '#ECEBF5',
  },
  photoCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#F3EEFF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoImg: { width: 68, height: 68, borderRadius: 34 },
  photoTitle: { fontSize: 14, fontWeight: '700', color: Colors.gray900 },
  photoSub: { fontSize: 11, color: Colors.gray500, marginTop: 2 },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#F3EEFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  photoBtnTxt: { fontSize: 11, fontWeight: '700', color: Colors.primary },

  sectionCard: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#ECEBF5',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#163E57',
    marginBottom: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#45556C',
    marginTop: 10,
    marginBottom: 5,
  },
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
  inputErr: { borderColor: '#DC2626' },
  errTxt: { fontSize: 11, color: '#DC2626', marginTop: 3 },
  textArea: { minHeight: 70, textAlignVertical: 'top' },
  twoCol: { flexDirection: 'row', gap: 10 },

  selectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#F8FAFC',
  },
  selectTxt: { fontSize: 13, fontWeight: '500', color: '#163E57', flex: 1 },

  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#F8FAFC',
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipTxt: { fontSize: 12, fontWeight: '600', color: '#45556C' },
  chipTxtActive: { color: Colors.white },

  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 10,
  },
  switchLabel: { fontSize: 13, fontWeight: '600', color: '#163E57' },
  switchSub: { fontSize: 11, color: Colors.gray500 },

  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
  },
  docLabel: { fontSize: 12, fontWeight: '600', color: '#163E57' },
  docSub: { fontSize: 11, color: Colors.gray500, marginTop: 2 },
  docPickBtn: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  docPickTxt: { fontSize: 11, fontWeight: '700', color: Colors.primary },
  docRemoveBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: Colors.white,
    alignItems: 'center',
  },
  cancelBtnTxt: { fontSize: 13, fontWeight: '700', color: '#45556C' },
  draftBtn: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
  },
  draftBtnTxt: { fontSize: 13, fontWeight: '700', color: '#B45309' },
  submitBtn: {
    flex: 1.5,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  submitBtnTxt: { fontSize: 13, fontWeight: '700', color: Colors.white },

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
  optionTitle: { fontSize: 13, fontWeight: '600', color: '#163E57' },
  optionSub: { fontSize: 11, color: Colors.gray500, marginTop: 2 },
});
