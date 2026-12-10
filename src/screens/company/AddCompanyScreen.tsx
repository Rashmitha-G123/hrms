import React, { useState, useEffect } from 'react';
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
  Image,
  Modal,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { Colors, Typography, Spacing, Radius, Shadow } from '../../design-system/tokens';
import {
  ClientCompany,
  UploadFileAsset,
  createCompanyApi,
  updateCompanyApi,
  fetchCompanyOverviewApi,
  resolveMediaUrl,
} from '../../services/companyService';

const INDUSTRIES = [
  'Information Technology',
  'Software & IT',
  'Real Estate & Construction',
  'Manufacturing',
  'Healthcare',
  'Finance & Banking',
  'Education',
  'Retail & E-Commerce',
  'Consulting',
  'Other',
];

export default function AddCompanyScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; companyData?: string }>();
  const companyIdParam = params.id && params.id.trim() !== '' ? params.id.trim() : undefined;
  const isEdit = Boolean(companyIdParam);

  const [loadingInitial, setLoadingInitial] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Form Fields
  const [name, setName] = useState('');
  const [companyCode, setCompanyCode] = useState('');
  const [companyType, setCompanyType] = useState<'Company' | 'Individual'>('Company');
  const [industry, setIndustry] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [website, setWebsite] = useState('');

  // Address
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [country, setCountry] = useState('India');
  const [pincode, setPincode] = useState('');

  // Tax
  const [gstNumber, setGstNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');

  // Contact Person
  const [contactPersonName, setContactPersonName] = useState('');
  const [designation, setDesignation] = useState('');
  const [contactPersonEmail, setContactPersonEmail] = useState('');
  const [contactPersonPhone, setContactPersonPhone] = useState('');

  // Logo
  const [logoAsset, setLogoAsset] = useState<UploadFileAsset | null>(null);
  const [existingLogoUrl, setExistingLogoUrl] = useState<string | undefined>(undefined);

  // Industry Dropdown Modal
  const [showIndustryModal, setShowIndustryModal] = useState(false);

  const resetForm = () => {
    setName('');
    setCompanyCode('');
    setCompanyType('Company');
    setIndustry('');
    setEmail('');
    setPhone('');
    setAlternatePhone('');
    setWebsite('');
    setAddressLine1('');
    setAddressLine2('');
    setCity('');
    setStateName('');
    setCountry('India');
    setPincode('');
    setGstNumber('');
    setPanNumber('');
    setContactPersonName('');
    setDesignation('');
    setContactPersonEmail('');
    setContactPersonPhone('');
    setLogoAsset(null);
    setExistingLogoUrl(undefined);
    setFieldErrors({});
  };

  const populateFields = (c: ClientCompany) => {
    if (!c) return;
    setName(c.name || '');
    setCompanyCode(c.companyId || '');
    setCompanyType(c.companyType === 'Individual' ? 'Individual' : 'Company');
    setIndustry(c.industry || '');
    setEmail(c.email || '');
    setPhone(c.phone || '');
    setAlternatePhone(c.alternatePhone || '');
    setWebsite(c.website || '');
    setAddressLine1(c.addressLine1 || '');
    setAddressLine2(c.addressLine2 || '');
    setCity(c.city || '');
    setStateName(c.state || '');
    setCountry(c.country || 'India');
    setPincode(c.pincode || '');
    setGstNumber(c.gstNumber || '');
    setPanNumber(c.panNumber || '');
    setContactPersonName(c.contactPersonName || '');
    setDesignation(c.designation || '');
    setContactPersonEmail(c.contactPersonEmail || '');
    setContactPersonPhone(c.contactPersonPhone || '');
    setExistingLogoUrl(resolveMediaUrl(c.logo));
  };

  useEffect(() => {
    if (!companyIdParam) {
      resetForm();
      return;
    }

    let populated = false;
    if (params.companyData && params.companyData.trim() !== '') {
      try {
        const parsed = JSON.parse(params.companyData);
        populateFields(parsed);
        populated = true;
      } catch {
        // ignore JSON parse error
      }
    }

    (async () => {
      if (!populated) setLoadingInitial(true);
      try {
        const ov = await fetchCompanyOverviewApi(companyIdParam);
        if (ov?.company) populateFields(ov.company);
      } catch (err) {
        console.warn('Could not refresh company details for edit:', err);
      } finally {
        setLoadingInitial(false);
      }
    })();
  }, [companyIdParam, params.companyData]);

  const handlePickLogo = async () => {
    if (Platform.OS === 'web') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = (e: any) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const url = URL.createObjectURL(file);
        setLogoAsset({ uri: url, name: file.name, type: file.type || 'image/jpeg', file });
      };
      input.click();
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.85,
    });

    if (!result.canceled && result.assets?.[0]) {
      const asset = result.assets[0];
      const fileName = asset.fileName || asset.uri.split('/').pop() || 'logo.jpg';
      setLogoAsset({
        uri: asset.uri,
        name: fileName,
        type: asset.mimeType || 'image/jpeg',
      });
    }
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!name.trim()) {
      errs.name = 'Company name is required';
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Enter a valid email address';
    }
    if (contactPersonEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactPersonEmail.trim())) {
      errs.contactPersonEmail = 'Enter a valid contact person email';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) {
      Alert.alert('Required Fields', 'Please check highlighted fields.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, any> = {
        name: name.trim(),
        companyType,
        industry: industry.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        alternatePhone: alternatePhone.trim() || undefined,
        website: website.trim() || undefined,
        addressLine1: addressLine1.trim() || undefined,
        addressLine2: addressLine2.trim() || undefined,
        city: city.trim() || undefined,
        state: stateName.trim() || undefined,
        country: country.trim() || undefined,
        pincode: pincode.trim() || undefined,
        gstNumber: gstNumber.trim().toUpperCase() || undefined,
        panNumber: panNumber.trim().toUpperCase() || undefined,
        contactPersonName: contactPersonName.trim() || undefined,
        designation: designation.trim() || undefined,
        contactPersonEmail: contactPersonEmail.trim() || undefined,
        contactPersonPhone: contactPersonPhone.trim() || undefined,
      };
      if (companyCode.trim()) {
        payload.companyId = companyCode.trim();
      }

      if (isEdit && companyIdParam) {
        await updateCompanyApi(companyIdParam, payload, logoAsset);
        resetForm();
        router.replace('/(tabs)/companies' as any);
        Alert.alert('Success', 'Client company updated successfully!');
      } else {
        await createCompanyApi(payload, logoAsset);
        resetForm();
        router.replace('/(tabs)/companies' as any);
        Alert.alert('Success', 'Client company created successfully!');
      }
    } catch (err: any) {
      const msg: string = err?.message || `Failed to ${isEdit ? 'update' : 'create'} company.`;
      const lower = msg.toLowerCase();
      if (lower.includes('email')) {
        setFieldErrors((p) => ({ ...p, email: msg }));
      } else if (lower.includes('name')) {
        setFieldErrors((p) => ({ ...p, name: msg }));
      } else if (lower.includes('companyid')) {
        setFieldErrors((p) => ({ ...p, companyId: msg }));
      }
      Alert.alert('Error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const previewUri = logoAsset?.uri || existingLogoUrl;

  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <LinearGradient
        colors={['#2b7eff', '#2b7eff']}
        style={s.header}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <View style={s.blob} />
        <View style={s.headerTop}>
          <TouchableOpacity
            onPress={() => router.replace('/(tabs)/companies' as any)}
            style={s.backBtn}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={20} color={Colors.white} />
          </TouchableOpacity>
          <Text style={s.headerTitle} numberOfLines={1}>
            {isEdit ? 'Edit Company' : 'Add Company'}
          </Text>
          <View style={s.badgeSmall}>
            <Text style={s.badgeSmallTxt}>{companyType}</Text>
          </View>
        </View>
        <View style={s.curve} />
      </LinearGradient>

      {loadingInitial ? (
        <View style={s.centerLoading}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={{ marginTop: 10, color: Colors.gray500, fontSize: 13 }}>
            Loading company details...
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
            {/* Logo Picker */}
            <View style={[s.logoPickerRow, Shadow.sm]}>
              <TouchableOpacity style={s.logoPreviewBox} onPress={handlePickLogo} activeOpacity={0.85}>
                {previewUri ? (
                  <Image source={{ uri: previewUri }} style={s.logoImg} resizeMode="cover" />
                ) : (
                  <Ionicons name="image-outline" size={26} color={Colors.primary} />
                )}
              </TouchableOpacity>
              <View style={{ flex: 1 }}>
                <Text style={s.sectionTitle}>Company Logo</Text>
                <Text style={s.helperTxt}>PNG, JPG or WEBP up to 5 MB</Text>
                <TouchableOpacity style={s.uploadBtn} onPress={handlePickLogo}>
                  <Ionicons name="cloud-upload-outline" size={14} color={Colors.primary} />
                  <Text style={s.uploadBtnTxt}>
                    {previewUri ? 'Change Logo' : 'Upload Logo'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Company Type Toggle */}
            <View style={[s.sectionCard, Shadow.sm]}>
              <Text style={s.fieldLabel}>Company Type</Text>
              <View style={s.tabToggleRow}>
                {(['Company', 'Individual'] as const).map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[s.tabToggleBtn, companyType === t && s.tabToggleBtnActive]}
                    onPress={() => setCompanyType(t)}
                  >
                    <Ionicons
                      name={t === 'Company' ? 'business-outline' : 'person-outline'}
                      size={15}
                      color={companyType === t ? Colors.white : Colors.gray600}
                    />
                    <Text style={[s.tabToggleTxt, companyType === t && s.tabToggleTxtActive]}>
                      {t}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Basic Info Card */}
            <View style={[s.sectionCard, Shadow.sm]}>
              <Text style={s.groupHeading}>Basic Details</Text>

              <View style={s.fieldCol}>
                <Text style={s.fieldLabel}>
                  Company Name <Text style={s.req}>*</Text>
                </Text>
                <TextInput
                  style={[s.inputBox, !!fieldErrors.name && s.inputError]}
                  placeholder="e.g. Vertex Solutions Pvt Ltd"
                  placeholderTextColor={Colors.gray400}
                  value={name}
                  onChangeText={(v) => {
                    setName(v);
                    if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: '' }));
                  }}
                />
                {!!fieldErrors.name && <Text style={s.errTxt}>{fieldErrors.name}</Text>}
              </View>

              <View style={s.formRow}>
                <View style={[s.fieldCol, { flex: 1 }]}>
                  <Text style={s.fieldLabel}>Company Code</Text>
                  <TextInput
                    style={[s.inputBox, !!fieldErrors.companyId && s.inputError]}
                    placeholder="Auto (CMP-001)"
                    placeholderTextColor={Colors.gray400}
                    value={companyCode}
                    onChangeText={(v) => {
                      setCompanyCode(v);
                      if (fieldErrors.companyId) setFieldErrors((p) => ({ ...p, companyId: '' }));
                    }}
                  />
                  {!!fieldErrors.companyId && <Text style={s.errTxt}>{fieldErrors.companyId}</Text>}
                </View>

                <View style={[s.fieldCol, { flex: 1 }]}>
                  <Text style={s.fieldLabel}>Industry</Text>
                  <TouchableOpacity
                    style={s.selectBox}
                    onPress={() => setShowIndustryModal(true)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[s.selectValTxt, !industry && { color: Colors.gray400, fontWeight: '400' }]}
                      numberOfLines={1}
                    >
                      {industry || 'Select industry'}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color={Colors.gray400} />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={s.formRow}>
                <View style={[s.fieldCol, { flex: 1 }]}>
                  <Text style={s.fieldLabel}>Email</Text>
                  <TextInput
                    style={[s.inputBox, !!fieldErrors.email && s.inputError]}
                    placeholder="hello@company.com"
                    placeholderTextColor={Colors.gray400}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={email}
                    onChangeText={(v) => {
                      setEmail(v);
                      if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                    }}
                  />
                  {!!fieldErrors.email && <Text style={s.errTxt}>{fieldErrors.email}</Text>}
                </View>

                <View style={[s.fieldCol, { flex: 1 }]}>
                  <Text style={s.fieldLabel}>Phone</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="Phone number"
                    placeholderTextColor={Colors.gray400}
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={setPhone}
                  />
                </View>
              </View>

              <View style={s.formRow}>
                <View style={[s.fieldCol, { flex: 1, marginBottom: 0 }]}>
                  <Text style={s.fieldLabel}>Alternate Phone</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="Alternate phone"
                    placeholderTextColor={Colors.gray400}
                    keyboardType="phone-pad"
                    value={alternatePhone}
                    onChangeText={setAlternatePhone}
                  />
                </View>

                <View style={[s.fieldCol, { flex: 1, marginBottom: 0 }]}>
                  <Text style={s.fieldLabel}>Website</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="https://company.com"
                    placeholderTextColor={Colors.gray400}
                    autoCapitalize="none"
                    value={website}
                    onChangeText={setWebsite}
                  />
                </View>
              </View>
            </View>

            {/* Address Card */}
            <View style={[s.sectionCard, Shadow.sm]}>
              <Text style={s.groupHeading}>Address & Location</Text>

              <View style={s.fieldCol}>
                <Text style={s.fieldLabel}>Address Line 1</Text>
                <TextInput
                  style={s.inputBox}
                  placeholder="Street, building or tech park"
                  placeholderTextColor={Colors.gray400}
                  value={addressLine1}
                  onChangeText={setAddressLine1}
                />
              </View>

              <View style={s.fieldCol}>
                <Text style={s.fieldLabel}>Address Line 2</Text>
                <TextInput
                  style={s.inputBox}
                  placeholder="Suite, floor or landmark"
                  placeholderTextColor={Colors.gray400}
                  value={addressLine2}
                  onChangeText={setAddressLine2}
                />
              </View>

              <View style={s.formRow}>
                <View style={[s.fieldCol, { flex: 1 }]}>
                  <Text style={s.fieldLabel}>City</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="City"
                    placeholderTextColor={Colors.gray400}
                    value={city}
                    onChangeText={setCity}
                  />
                </View>
                <View style={[s.fieldCol, { flex: 1 }]}>
                  <Text style={s.fieldLabel}>State</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="State"
                    placeholderTextColor={Colors.gray400}
                    value={stateName}
                    onChangeText={setStateName}
                  />
                </View>
              </View>

              <View style={s.formRow}>
                <View style={[s.fieldCol, { flex: 1, marginBottom: 0 }]}>
                  <Text style={s.fieldLabel}>Country</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="India"
                    placeholderTextColor={Colors.gray400}
                    value={country}
                    onChangeText={setCountry}
                  />
                </View>
                <View style={[s.fieldCol, { flex: 1, marginBottom: 0 }]}>
                  <Text style={s.fieldLabel}>Pincode</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="560001"
                    placeholderTextColor={Colors.gray400}
                    keyboardType="numeric"
                    value={pincode}
                    onChangeText={setPincode}
                  />
                </View>
              </View>
            </View>

            {/* Tax & Registration Card */}
            <View style={[s.sectionCard, Shadow.sm]}>
              <Text style={s.groupHeading}>Tax & Registration</Text>

              <View style={s.formRow}>
                <View style={[s.fieldCol, { flex: 1, marginBottom: 0 }]}>
                  <Text style={s.fieldLabel}>GST Number</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="29ABCDE1234F1Z5"
                    placeholderTextColor={Colors.gray400}
                    autoCapitalize="characters"
                    value={gstNumber}
                    onChangeText={setGstNumber}
                  />
                </View>
                <View style={[s.fieldCol, { flex: 1, marginBottom: 0 }]}>
                  <Text style={s.fieldLabel}>PAN Number</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="ABCDE1234F"
                    placeholderTextColor={Colors.gray400}
                    autoCapitalize="characters"
                    value={panNumber}
                    onChangeText={setPanNumber}
                  />
                </View>
              </View>
            </View>

            {/* Contact Person Card */}
            <View style={[s.sectionCard, Shadow.sm]}>
              <Text style={s.groupHeading}>Primary Contact Person</Text>

              <View style={s.formRow}>
                <View style={[s.fieldCol, { flex: 1 }]}>
                  <Text style={s.fieldLabel}>Contact Name</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="Full name"
                    placeholderTextColor={Colors.gray400}
                    value={contactPersonName}
                    onChangeText={setContactPersonName}
                  />
                </View>
                <View style={[s.fieldCol, { flex: 1 }]}>
                  <Text style={s.fieldLabel}>Designation</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="e.g. Director"
                    placeholderTextColor={Colors.gray400}
                    value={designation}
                    onChangeText={setDesignation}
                  />
                </View>
              </View>

              <View style={s.formRow}>
                <View style={[s.fieldCol, { flex: 1, marginBottom: 0 }]}>
                  <Text style={s.fieldLabel}>Contact Email</Text>
                  <TextInput
                    style={[s.inputBox, !!fieldErrors.contactPersonEmail && s.inputError]}
                    placeholder="person@company.com"
                    placeholderTextColor={Colors.gray400}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={contactPersonEmail}
                    onChangeText={(v) => {
                      setContactPersonEmail(v);
                      if (fieldErrors.contactPersonEmail) {
                        setFieldErrors((p) => ({ ...p, contactPersonEmail: '' }));
                      }
                    }}
                  />
                  {!!fieldErrors.contactPersonEmail && (
                    <Text style={s.errTxt}>{fieldErrors.contactPersonEmail}</Text>
                  )}
                </View>
                <View style={[s.fieldCol, { flex: 1, marginBottom: 0 }]}>
                  <Text style={s.fieldLabel}>Contact Phone</Text>
                  <TextInput
                    style={s.inputBox}
                    placeholder="Mobile number"
                    placeholderTextColor={Colors.gray400}
                    keyboardType="phone-pad"
                    value={contactPersonPhone}
                    onChangeText={setContactPersonPhone}
                  />
                </View>
              </View>
            </View>

            {/* Action Buttons */}
            <View style={s.btnRow}>
              <TouchableOpacity
                style={s.cancelBtn}
                onPress={() => router.replace('/(tabs)/companies' as any)}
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
                      {isEdit ? 'Save Changes' : 'Create Company'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <View style={{ height: 110 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* Industry Picker Modal */}
      <Modal
        visible={showIndustryModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowIndustryModal(false)}
      >
        <TouchableOpacity
          style={s.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowIndustryModal(false)}
        >
          <View style={s.modalCard} onStartShouldSetResponder={() => true}>
            <View style={s.modalCardHeader}>
              <Text style={s.modalCardHeaderTxt}>SELECT INDUSTRY</Text>
              <TouchableOpacity onPress={() => setShowIndustryModal(false)}>
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {INDUSTRIES.map((ind) => {
                const selected = industry === ind;
                return (
                  <TouchableOpacity
                    key={ind}
                    style={[s.dropdownRow, selected && s.dropdownRowActive]}
                    onPress={() => {
                      setIndustry(ind);
                      setShowIndustryModal(false);
                    }}
                  >
                    <Text style={[s.dropdownRowTxt, selected && s.dropdownRowTxtActive]}>
                      {ind}
                    </Text>
                    {selected && <Ionicons name="checkmark" size={18} color="#FFFFFF" />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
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
    textAlign: 'center',
    marginHorizontal: 8,
  },
  badgeSmall: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  badgeSmallTxt: { fontSize: 11, fontWeight: '700', color: Colors.white },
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

  centerLoading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { flex: 1, marginTop: -24 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 12 },

  logoPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.white,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    marginBottom: 12,
  },
  logoPreviewBox: {
    width: 62,
    height: 62,
    borderRadius: 14,
    backgroundColor: '#EAF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  logoImg: { width: '100%', height: '100%' },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: Colors.gray900 },
  helperTxt: { fontSize: 11, color: Colors.gray500, marginTop: 2 },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  uploadBtnTxt: { fontSize: 12, fontWeight: '700', color: Colors.primary },

  sectionCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: Radius.sm,
  },
  tabToggleBtnActive: { backgroundColor: Colors.primary },
  tabToggleTxt: { fontSize: 13, fontWeight: '600', color: Colors.gray600 },
  tabToggleTxtActive: { color: Colors.white, fontWeight: '700' },

  groupHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.gray900,
    marginBottom: 12,
  },
  formRow: { flexDirection: 'row', gap: 10 },
  fieldCol: { marginBottom: 12 },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
    marginBottom: 6,
  },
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

  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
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
    maxHeight: 440,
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
  dropdownRowTxt: { fontSize: 13, fontWeight: '500', color: Colors.gray700 },
  dropdownRowTxtActive: { color: '#FFFFFF', fontWeight: '700' },
});
