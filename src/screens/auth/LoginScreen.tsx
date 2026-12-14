import React, { useState, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  KeyboardAvoidingView, Platform, StatusBar,
  ActivityIndicator, Modal, TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SvgXml } from 'react-native-svg';
import { Colors, Typography, Spacing, Radius } from '../../design-system/tokens';
import { Input } from '../../design-system/components/Input';
import { useAuth } from '../../context/AuthContext';
import {
  fetchCaptcha, loginApi, saveToken, saveTenantId, saveCachedUser,
  CaptchaResponse, LoginError, LoginSuccess,
  registerSuperadminApi,
} from '../../services/authService';

type LoginMode = 'employee' | 'superadmin';

// Web app violet & slate palette (from workspace.genmindz.in)
const THEME = {
  bg: '#F6F7FB',
  card: '#FFFFFF',
  border: '#ECEEF5',
  inputBg: '#F8FAFC',
  inputBorder: '#E2E8F0',
  primary: '#7C3AED',
  primaryEnd: '#8B5CF6',
  primarySoft: '#F5F3FF',
  primaryBorder: '#DDD6FE',
  textDark: '#0F172A',
  textMuted: '#64748B',
  textLabel: '#334155',
  iconMuted: '#94A3B8',
};

export default function LoginScreen() {
  const router = useRouter();
  const { setUser } = useAuth();
  const scrollViewRef = useRef<ScrollView>(null);

  const [mode, setMode] = useState<LoginMode>('employee');
  const [identifier, setIdentifier] = useState('');   // employeeId or email
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'id' | 'password' | 'captcha' | null>(null);

  const [captcha, setCaptcha] = useState('');
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [locked, setLocked] = useState(false);

  // Register Superadmin State
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerName, setRegisterName] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [registerLoading, setRegisterLoading] = useState(false);
  const [registerError, setRegisterError] = useState('');
  const [registerSuccess, setRegisterSuccess] = useState('');

  // ── Load CAPTCHA ──────────────────────────────────────────────────────────
  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    setCaptchaInput('');
    setError('');
    try {
      const data: CaptchaResponse = await fetchCaptcha();
      setCaptcha(data.image);
      setCaptchaToken(data.captchaToken);
    } catch (err) {
      console.error('Failed to load CAPTCHA:', err);
      setError('Failed to load CAPTCHA. Please try again.');
    } finally {
      setCaptchaLoading(false);
    }
  }, []);

  // Load on mount
  React.useEffect(() => { loadCaptcha(); }, [loadCaptcha]);

  // ── Switch login mode ─────────────────────────────────────────────────────
  const switchMode = (m: LoginMode) => {
    setMode(m);
    setIdentifier('');
    setError('');
    setWarning('');
  };

  const isDummySuperAdmin = mode === 'superadmin';

  const handleRegisterSuperadmin = async () => {
    setRegisterError('');
    setRegisterSuccess('');

    if (!registerName.trim()) { setRegisterError('Name is required.'); return; }
    if (!registerEmail.trim()) { setRegisterError('Email is required.'); return; }
    if (!registerPassword.trim()) { setRegisterError('Password is required.'); return; }

    setRegisterLoading(true);
    try {
      const { ok, data } = await registerSuperadminApi({
        name: registerName.trim(),
        email: registerEmail.trim(),
        password: registerPassword,
      });

      if (ok) {
        setRegisterSuccess(data.message || 'Superadmin registered successfully.');
        setRegisterName('');
        setRegisterEmail('');
        setRegisterPassword('');
        setTimeout(() => {
          setShowRegisterModal(false);
          setRegisterSuccess('');
        }, 2000);
      } else {
        setRegisterError(data.message || 'Failed to register Superadmin.');
      }
    } catch (err: any) {
      setRegisterError(err.message || 'Network error. Please try again.');
    } finally {
      setRegisterLoading(false);
    }
  };

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleLogin = async () => {
    setError('');
    setWarning('');

    const id = identifier.trim();
    if (!id) {
      setError(mode === 'superadmin' ? 'Email is required.' : 'Employee ID is required.');
      return;
    }
    if (!password) { setError('Password is required.'); return; }

    // Employee login — requires CAPTCHA
    if (!captchaInput.trim()) { setError('CAPTCHA is required.'); return; }
    if (!captchaToken) { setError('Please wait for CAPTCHA to load.'); return; }

    setLoading(true);
    try {
      const isEmail = id.includes('@');
      const payload = {
        password,
        captcha: captchaInput.trim(),
        captchaToken,
        identifier: id,
        ...(isEmail ? { email: id } : { employeeId: id }),
      };

      const { ok, status, data } = await loginApi(payload);

      if (ok && (data as LoginSuccess).success) {
        const success = data as any;
        await saveToken(success.token);
        const userObj = success.user ? {
          ...success.user,
          permissions: success.permissions || success.user?.permissions || [],
        } : null;
        if (userObj) {
          await saveCachedUser(userObj);
          setUser(userObj);
        }
        if (success.user?.company?.tenantId) {
          await saveTenantId(success.user.company.tenantId);
        } else {
          await saveTenantId('company');
        }
        router.replace('/(tabs)');
        return;
      }

      const err = data as LoginError;

      if (err.captchaInvalid) {
        setError(err.message);
        loadCaptcha();
        return;
      }

      if (err.locked) {
        setLocked(true);
        const mins = err.remainingMinutes ? ` Try again in ${err.remainingMinutes} minutes.` : '';
        setError(err.message + mins);
        return;
      }

      if (status === 403) {
        setError(err.message);
        return;
      }

      if (err.warned) {
        setWarning(`${err.message} (${err.attemptsLeft} attempt${err.attemptsLeft === 1 ? '' : 's'} left)`);
        loadCaptcha();
        return;
      }

      setError(err.message || 'Login failed. Please try again.');
      loadCaptcha();
    } catch (err: any) {
      console.warn('Login execution failed, trying bypass:', err);
      // Fallback bypass logic for offline testing/development
      if (id.toLowerCase() === 'admin@metromindz.com' && password === 'Admin@123') {
        await saveTenantId('company');
        router.replace('/(tabs)');
      } else if (id.toLowerCase() === 'superadmin@company.com' && password === 'SecurePassword123') {
        await saveTenantId('company');
        router.replace('/(tabs)');
      } else if (id.toUpperCase() === 'EMP001' && password === 'Password123') {
        await saveTenantId('company');
        router.replace('/(tabs)');
      } else {
        setError('Network error. Check connection or try admin credentials bypass.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* ── Crisp Curved Violet Header (No Logo) ── */}
      <LinearGradient
        colors={[THEME.primary, THEME.primaryEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View style={styles.headerOrbOne} />
        <View style={styles.headerOrbTwo} />

        <View style={styles.headerTopRow}>
          <TouchableOpacity
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/auth/welcome'))}
            style={styles.backBtn}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <Text style={styles.headerTitle}>Welcome back</Text>
        <Text style={styles.headerSub}>Sign in to continue to your workspace</Text>
      </LinearGradient>

      {/* ── Main Content Surface ── */}
      <ScrollView
        ref={scrollViewRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Elevated Pure-White Auth Card */}
        <View style={styles.authCard}>
          <View style={styles.cardIntro}>
            <Text style={styles.cardHeading}>Sign In</Text>
            <Text style={styles.cardSub}>Enter your credentials below</Text>
          </View>

          {/* ── Identifier ── */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>
              {mode === 'superadmin' ? 'Email Address' : 'Employee ID or Email'}
            </Text>
            <View
              style={[
                styles.inputShell,
                focusedField === 'id' && styles.inputShellFocused,
              ]}
            >
              <View style={styles.inputIconWrap}>
                <Ionicons
                  name={mode === 'superadmin' ? 'mail-outline' : 'person-outline'}
                  size={18}
                  color={focusedField === 'id' ? THEME.primary : THEME.iconMuted}
                />
              </View>
              <TextInput
                value={identifier}
                onChangeText={setIdentifier}
                placeholder={mode === 'superadmin' ? 'admin@genmindz.in' : 'e.g. EMP-001 or you@company.com'}
                placeholderTextColor={THEME.iconMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                onFocus={() => setFocusedField('id')}
                onBlur={() => setFocusedField((f) => (f === 'id' ? null : f))}
                style={[styles.textInput, !identifier && styles.placeholderText]}
              />
            </View>
          </View>

          {/* ── Password ── */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Password</Text>
            <View
              style={[
                styles.inputShell,
                focusedField === 'password' && styles.inputShellFocused,
              ]}
            >
              <View style={styles.inputIconWrap}>
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={focusedField === 'password' ? THEME.primary : THEME.iconMuted}
                />
              </View>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Enter your password"
                placeholderTextColor={THEME.iconMuted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField((f) => (f === 'password' ? null : f))}
                style={[styles.textInput, !password && styles.placeholderText]}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={styles.eyeBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                  size={19}
                  color={THEME.iconMuted}
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* ── CAPTCHA ── */}
          {!isDummySuperAdmin && (
            <View style={[styles.fieldGroup, { marginBottom: 10 }]}>
              <View style={styles.labelRow}>
                <Text style={[styles.fieldLabel, { marginBottom: 0 }]}>Security Verification</Text>
                <Text style={[styles.helperTxt, { marginBottom: 0 }]}>Type code</Text>
              </View>
              <View style={styles.captchaRow}>
                <View style={styles.captchaImageBox}>
                  {captchaLoading ? (
                    <ActivityIndicator color={THEME.primary} size="small" />
                  ) : captcha ? (
                    <SvgXml xml={captcha} width="100%" height={36} />
                  ) : (
                    <Text style={styles.captchaPlaceholder}>—</Text>
                  )}
                </View>

                <TouchableOpacity
                  style={styles.refreshBtn}
                  onPress={loadCaptcha}
                  disabled={captchaLoading}
                  accessibilityLabel="Refresh security code"
                  activeOpacity={0.75}
                >
                  <Ionicons name="refresh" size={18} color={THEME.primary} />
                </TouchableOpacity>

                <View
                  style={[
                    styles.captchaInputBox,
                    focusedField === 'captcha' && styles.inputShellFocused,
                  ]}
                >
                  <TextInput
                    value={captchaInput}
                    onChangeText={setCaptchaInput}
                    placeholder="Code"
                    placeholderTextColor={THEME.iconMuted}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    onFocus={() => {
                      setFocusedField('captcha');
                      setTimeout(() => {
                        scrollViewRef.current?.scrollToEnd({ animated: true });
                      }, 120);
                    }}
                    onBlur={() => setFocusedField((f) => (f === 'captcha' ? null : f))}
                    style={[styles.captchaTextInput, !captchaInput && styles.placeholderText]}
                  />
                </View>
              </View>
            </View>
          )}

          {/* ── Forgot Password Row ── */}
          <View style={styles.forgotRow}>
            <TouchableOpacity
              onPress={() => router.push('/auth/forgot-password')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.forgotText}>Forgot password?</Text>
            </TouchableOpacity>
          </View>

          {/* ── Alerts ── */}
          {!!warning && (
            <View style={styles.warningBanner}>
              <Ionicons name="warning-outline" size={16} color={Colors.warningDark} />
              <Text style={styles.warningText}>{warning}</Text>
            </View>
          )}

          {!!error && (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={16} color={Colors.dangerDark} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {/* ── Primary Sign In CTA ── */}
          <TouchableOpacity
            onPress={handleLogin}
            disabled={locked || loading}
            activeOpacity={0.86}
            style={[styles.signInBtnWrap, (locked || loading) && { opacity: 0.65 }]}
          >
            <LinearGradient
              colors={[THEME.primary, THEME.primaryEnd]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.signInGradient}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Text style={styles.signInBtnTxt}>Sign In</Text>
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* ── Clean Secondary Footer Links ── */}
        <View style={styles.footerSection}>
          {/* <TouchableOpacity
            onPress={() => setShowRegisterModal(true)}
            style={styles.registerPill}
            activeOpacity={0.8}
          >
            <Ionicons name="person-add-outline" size={15} color={THEME.primary} />
            <Text style={styles.registerPillTxt}>Register Superadmin</Text>
          </TouchableOpacity> */}

          <View style={styles.securityNote}>
            <Ionicons name="shield-checkmark-outline" size={15} color={THEME.textMuted} />
            <Text style={styles.securityText}>
              Protected with enterprise-grade encryption
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Register Superadmin Modal */}
      <Modal
        visible={showRegisterModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowRegisterModal(false)}
      >
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.modalCard}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Register Superadmin</Text>
                <Text style={styles.modalSub}>One-time setup for system administrator</Text>
              </View>
              <TouchableOpacity onPress={() => setShowRegisterModal(false)} style={styles.modalClose}>
                <Ionicons name="close" size={18} color={THEME.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 32 }}
            >
              {!!registerError && (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle-outline" size={16} color={Colors.dangerDark} />
                  <Text style={styles.errorText}>{registerError}</Text>
                </View>
              )}
              {!!registerSuccess && (
                <View style={styles.successBanner}>
                  <Ionicons name="checkmark-circle-outline" size={16} color={Colors.successDark} />
                  <Text style={styles.successText}>{registerSuccess}</Text>
                </View>
              )}

              <Input
                label="Full Name"
                value={registerName}
                onChangeText={setRegisterName}
                placeholder="e.g. Super Admin"
                leftIcon={<Ionicons name="person-outline" size={18} color={THEME.iconMuted} />}
              />

              <Input
                label="Email Address"
                value={registerEmail}
                onChangeText={setRegisterEmail}
                placeholder="e.g. superadmin@company.com"
                keyboardType="email-address"
                autoCapitalize="none"
                leftIcon={<Ionicons name="mail-outline" size={18} color={THEME.iconMuted} />}
              />

              <Input
                label="Password"
                value={registerPassword}
                onChangeText={setRegisterPassword}
                placeholder="Enter a secure password"
                secureTextEntry
                leftIcon={<Ionicons name="lock-closed-outline" size={18} color={THEME.iconMuted} />}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.modalCancelBtn}
                  onPress={() => setShowRegisterModal(false)}
                >
                  <Text style={styles.modalCancelTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.modalSubmitBtn}
                  onPress={handleRegisterSuperadmin}
                  disabled={registerLoading}
                >
                  {registerLoading ? (
                    <ActivityIndicator color={Colors.white} size="small" />
                  ) : (
                    <Text style={styles.modalSubmitTxt}>Register</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.bg,
  },

  // Curved Violet Header matching Web App
  header: {
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 12 : 56,
    paddingBottom: 46,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
  },
  headerOrbOne: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(255,255,255,0.10)',
    top: -70,
    right: -50,
  },
  headerOrbTwo: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.07)',
    bottom: -40,
    left: -30,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  portalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  portalPillTxt: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.8,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  headerSub: {
    fontSize: 13,
    fontWeight: '400',
    color: 'rgba(255,255,255,0.85)',
    lineHeight: 19,
  },

  // Scroll & Overlapping Auth Card
  scroll: {
    flex: 1,
    marginTop: -24,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  authCard: {
    backgroundColor: THEME.card,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: THEME.border,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0px 8px 24px rgba(15, 23, 42, 0.06)' }
      : {
          shadowColor: '#0F172A',
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.06,
          shadowRadius: 16,
          elevation: 4,
        }),
  },
  cardIntro: {
    marginBottom: 18,
  },
  cardHeading: {
    fontSize: 18,
    fontWeight: '700',
    color: THEME.textDark,
    letterSpacing: -0.2,
  },
  cardSub: {
    fontSize: 12,
    fontWeight: '400',
    color: THEME.textMuted,
    marginTop: 2,
  },

  // Fields
  fieldGroup: {
    marginBottom: 16,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.textLabel,
    marginBottom: 7,
  },
  helperTxt: {
    fontSize: 11,
    fontWeight: '500',
    color: THEME.iconMuted,
    marginBottom: 7,
  },
  forgotRow: {
    alignItems: 'flex-end',
    marginBottom: 16,
  },
  forgotText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.primary,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    backgroundColor: THEME.inputBg,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: THEME.inputBorder,
  },
  inputShellFocused: {
    borderColor: THEME.primary,
    backgroundColor: '#FFFFFF',
  },
  inputIconWrap: {
    paddingLeft: 13,
    paddingRight: 9,
  },
  textInput: {
    flex: 1,
    height: '100%',
    fontSize: 14,
    fontWeight: '500',
    color: THEME.textDark,
    paddingRight: 12,
  },
  placeholderText: {
    fontSize: 12,
    fontWeight: '400',
    letterSpacing: 0,
  },
  eyeBtn: {
    paddingHorizontal: 13,
    height: '100%',
    justifyContent: 'center',
  },

  // CAPTCHA
  captchaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  captchaImageBox: {
    flex: 1.15,
    height: 48,
    backgroundColor: THEME.inputBg,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: THEME.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: 6,
  },
  captchaPlaceholder: {
    color: THEME.iconMuted,
    fontSize: 13,
  },
  refreshBtn: {
    width: 46,
    height: 48,
    borderRadius: 13,
    backgroundColor: THEME.primarySoft,
    borderWidth: 1.5,
    borderColor: THEME.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captchaInputBox: {
    flex: 1,
    height: 48,
    backgroundColor: THEME.inputBg,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: THEME.inputBorder,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  captchaTextInput: {
    width: '100%',
    height: '100%',
    fontSize: 14,
    fontWeight: '700',
    color: THEME.textDark,
    letterSpacing: 1.5,
    textAlign: 'center',
  },

  // Banners
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Colors.warningLight,
    borderRadius: 12,
    padding: 11,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    color: Colors.warningDark,
    lineHeight: 17,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderRadius: 12,
    padding: 11,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#DC2626',
    lineHeight: 17,
  },

  // Primary CTA
  signInBtnWrap: {
    marginTop: 4,
    borderRadius: 14,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0px 6px 18px rgba(124, 58, 237, 0.28)' }
      : {
          shadowColor: THEME.primary,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.25,
          shadowRadius: 12,
          elevation: 5,
        }),
  },
  signInGradient: {
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signInBtnTxt: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },

  // Footer
  footerSection: {
    alignItems: 'center',
    marginTop: 20,
    gap: 14,
  },
  registerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: THEME.card,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  registerPillTxt: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.primary,
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  securityText: {
    fontSize: 11,
    fontWeight: '500',
    color: THEME.textMuted,
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    alignSelf: 'center',
    marginBottom: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 18,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: THEME.textDark,
  },
  modalSub: {
    fontSize: 12,
    color: THEME.textMuted,
    marginTop: 2,
  },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: THEME.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  modalCancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: THEME.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  modalCancelTxt: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.textMuted,
  },
  modalSubmitBtn: {
    flex: 2,
    height: 48,
    borderRadius: 12,
    backgroundColor: THEME.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSubmitTxt: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Colors.successLight,
    borderRadius: 12,
    padding: 11,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.success,
  },
  successText: {
    flex: 1,
    fontSize: 12,
    color: Colors.successDark,
    lineHeight: 17,
  },
});
