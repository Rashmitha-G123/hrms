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
  Image,
  Linking,
} from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Typography, Spacing, Radius, Shadow, IconBox } from '../../design-system/tokens';
import { useAuth } from '../../context/AuthContext';
import {
  ClientCompany,
  CompanyOverviewResponse,
  CompanyQuotation,
  fetchCompanyOverviewApi,
  updateProjectStatusApi,
  recordProjectPaymentApi,
  fetchQuotationsApi,
  fetchNextQuotationNumberApi,
  fetchQuotationLookupApi,
  createQuotationApi,
  updateQuotationApi,
  updateQuotationStatusApi,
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

const QUOTATION_STATUSES = ['Draft', 'Sent', 'Accepted', 'Declined', 'Expired', 'Converted'];

export default function CompanyDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { hasPermission, hasAnyPermission } = useAuth();

  const canEditCompany = hasPermission('company.edit');
  const canEditProject = hasPermission('project.edit');
  const canViewQuotations = hasAnyPermission(['quotation.view', 'quotation.view_all', 'quotation.create']);
  const canCreateQuotation = hasPermission('quotation.create');
  const canEditQuotation = hasAnyPermission(['quotation.edit', 'quotation.create']);
  const canChangeQuotationStatus = hasAnyPermission(['quotation.status', 'quotation.edit', 'quotation.create']);

  const [overview, setOverview] = useState<CompanyOverviewResponse | null>(null);
  const [projectsList, setProjectsList] = useState<any[]>([]);
  const [projectsTotal, setProjectsTotal] = useState(0);
  const [quotations, setQuotations] = useState<CompanyQuotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeTab, setActiveTab] = useState<'overview' | 'projects' | 'receipts' | 'quotations'>('overview');

  // Project Status Modal
  const [statusModalProject, setStatusModalProject] = useState<any>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Record Payment Modal
  const [paymentModalProject, setPaymentModalProject] = useState<any>(null);
  const [payAgreed, setPayAgreed] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [paySaving, setPaySaving] = useState(false);

  // Quotation Create/Edit Modal
  const [quotationModalVisible, setQuotationModalVisible] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<CompanyQuotation | null>(null);
  const [qNo, setQNo] = useState('');
  const [qSubject, setQSubject] = useState('');
  const [qDate, setQDate] = useState(new Date().toISOString().slice(0, 10));
  const [qValidUntil, setQValidUntil] = useState(
    new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10)
  );
  const [qItemDesc, setQItemDesc] = useState('');
  const [qItemQty, setQItemQty] = useState('1');
  const [qItemRate, setQItemRate] = useState('');
  const [qTaxRate, setQTaxRate] = useState('18');
  const [qNotes, setQNotes] = useState('');
  const [qSaving, setQSaving] = useState(false);

  // Quotation Status Modal
  const [qStatusTarget, setQStatusTarget] = useState<CompanyQuotation | null>(null);
  const [qStatusReason, setQStatusReason] = useState('');

  useEffect(() => {
    setOverview(null);
    setProjectsList([]);
    setProjectsTotal(0);
    setQuotations([]);
  }, [id]);

  const loadAll = useCallback(
    async (isPull = false) => {
      if (!id) return;
      if (!isPull) setLoading(true);
      try {
        const [ovRes, quotRes] = await Promise.all([
          fetchCompanyOverviewApi(id),
          canViewQuotations ? fetchQuotationsApi({ companyId: id }).catch(() => null) : null,
        ]);
        setOverview(ovRes);
        const totalFromMetrics = ovRes.metrics?.totalProjects;
        if (totalFromMetrics === 0) {
          setProjectsList([]);
          setProjectsTotal(0);
        } else {
          const scopedRecent = filterProjectsForCompany(ovRes.recentProjects, id, ovRes.company);
          setProjectsList(scopedRecent);
          setProjectsTotal(totalFromMetrics ?? scopedRecent.length);
        }
        if (quotRes?.quotations) {
          setQuotations(quotRes.quotations);
        }
      } catch (err: any) {
        Alert.alert('Error', err?.message || 'Failed to load company overview.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id, canViewQuotations]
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

  const company: ClientCompany | undefined = overview?.company;
  const financials = overview?.financials;
  const metrics = overview?.metrics;

  const handleChangeProjectStatus = async (
    nextStatus: 'in_progress' | 'completed' | 'pending' | 'on_hold'
  ) => {
    if (!statusModalProject) return;
    setStatusUpdating(true);
    try {
      await updateProjectStatusApi(statusModalProject._id, nextStatus);
      setStatusModalProject(null);
      loadAll(true);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to update project status.');
    } finally {
      setStatusUpdating(false);
    }
  };

  const openPaymentModal = (proj: any) => {
    setPaymentModalProject(proj);
    setPayAgreed(String(proj.paymentDetails?.totalAgreedAmount ?? proj.projectValue ?? ''));
    setPayAmount('');
    setPayMode('Bank Transfer');
    setPayRef('');
    setPayNotes('');
  };

  const handleRecordPayment = async () => {
    if (!paymentModalProject) return;
    const amt = parseFloat(payAmount || '0');
    const agreed = payAgreed.trim() ? parseFloat(payAgreed.trim()) : undefined;
    if (isNaN(amt) || amt < 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid payment amount.');
      return;
    }
    setPaySaving(true);
    try {
      const res = await recordProjectPaymentApi(paymentModalProject._id, {
        totalAgreedAmount: agreed,
        amount: amt,
        paymentMode: payMode,
        referenceNo: payRef.trim(),
        notes: payNotes.trim(),
      });
      Alert.alert('Payment Recorded', res.message || 'Payment recorded successfully.');
      setPaymentModalProject(null);
      loadAll(true);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to record payment.');
    } finally {
      setPaySaving(false);
    }
  };

  const openCreateQuotation = async () => {
    setEditingQuotation(null);
    setQSubject(`Quotation for ${company?.name || 'Client'}`);
    setQDate(new Date().toISOString().slice(0, 10));
    setQValidUntil(new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10));
    setQItemDesc('');
    setQItemQty('1');
    setQItemRate('');
    setQTaxRate('18');
    setQNotes('');
    setQuotationModalVisible(true);

    try {
      const [nextRes] = await Promise.all([
        fetchNextQuotationNumberApi().catch(() => null),
        fetchQuotationLookupApi().catch(() => null),
      ]);
      if (nextRes?.nextQuotationNo) setQNo(nextRes.nextQuotationNo);
    } catch {
      // ignore optional lookup errors
    }
  };

  const openEditQuotation = (q: CompanyQuotation) => {
    setEditingQuotation(q);
    setQNo(q.quotationNo || '');
    setQSubject(q.subject || '');
    setQDate((q.quotationDate || '').slice(0, 10) || new Date().toISOString().slice(0, 10));
    setQValidUntil((q.validUntil || '').slice(0, 10) || '');
    const first = q.items?.[0];
    setQItemDesc(first?.description || '');
    setQItemQty(String(first?.quantity ?? 1));
    setQItemRate(String(first?.rate ?? q.subtotal ?? 0));
    setQTaxRate(String(q.taxRate ?? 18));
    setQNotes(q.notes || '');
    setQuotationModalVisible(true);
  };

  const handleSaveQuotation = async () => {
    if (!qSubject.trim() || !qItemDesc.trim() || !qItemRate.trim()) {
      Alert.alert('Required Fields', 'Subject, line item description, and rate are required.');
      return;
    }
    const payload = {
      quotationNo: qNo.trim() || undefined,
      subject: qSubject.trim(),
      quotationDate: qDate,
      validUntil: qValidUntil || undefined,
      companyRef: id,
      clientName: company?.contactPersonName || company?.name,
      clientCompany: company?.name,
      clientEmail: company?.contactPersonEmail || company?.email,
      clientPhone: company?.contactPersonPhone || company?.phone,
      clientGst: company?.gstNumber,
      clientAddress: [company?.addressLine1, company?.city, company?.state].filter(Boolean).join(', '),
      items: [
        {
          description: qItemDesc.trim(),
          quantity: parseFloat(qItemQty) || 1,
          unit: 'Unit',
          rate: parseFloat(qItemRate) || 0,
          discountPercent: 0,
        },
      ],
      discountType: 'fixed',
      discountValue: 0,
      taxType: 'cgst_sgst',
      taxRate: parseFloat(qTaxRate) || 0,
      notes: qNotes.trim(),
      status: editingQuotation?.status || 'Draft',
    };

    setQSaving(true);
    try {
      if (editingQuotation) {
        await updateQuotationApi(editingQuotation._id, payload);
        Alert.alert('Updated', 'Quotation updated successfully.');
      } else {
        await createQuotationApi(payload);
        Alert.alert('Created', 'Quotation created successfully.');
      }
      setQuotationModalVisible(false);
      loadAll(true);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save quotation.');
    } finally {
      setQSaving(false);
    }
  };

  const handleUpdateQuotationStatus = async (status: string) => {
    if (!qStatusTarget) return;
    try {
      await updateQuotationStatusApi(qStatusTarget._id, status, qStatusReason.trim() || undefined);
      setQStatusTarget(null);
      setQStatusReason('');
      loadAll(true);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to update quotation status.');
    }
  };

  const paidPct =
    financials && financials.totalAgreedAmount > 0
      ? Math.min(100, Math.round((financials.totalPaid / financials.totalAgreedAmount) * 100))
      : 0;

  const logoUrl = resolveMediaUrl(company?.logo);

  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* Header matching Expenses & Attendance modules */}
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
            Company Details
          </Text>
          {canEditCompany && company ? (
            <TouchableOpacity
              style={s.headerAddBtn}
              onPress={() =>
                router.push({
                  pathname: '/(tabs)/companies-form',
                  params: { id: company._id, companyData: JSON.stringify(company) },
                } as any)
              }
              activeOpacity={0.85}
            >
              <Ionicons name="pencil-outline" size={14} color={Colors.white} />
              <Text style={s.headerAddBtnTxt}>Edit</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 34 }} />
          )}
        </View>
        <View style={s.curve} />
      </LinearGradient>

      {loading ? (
        <View style={s.centered}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={s.loadingTxt}>Loading company overview...</Text>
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
          {/* Identity Profile Card */}
          <View style={[s.heroCard, Shadow.sm]}>
            <View style={s.heroTopRow}>
              <View style={s.heroLogo}>
                {logoUrl ? (
                  <Image source={{ uri: logoUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                ) : (
                  <Text style={s.heroInitials}>
                    {(company?.name || 'C').slice(0, 2).toUpperCase()}
                  </Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <View style={s.badgeLine}>
                  {!!company?.companyId && (
                    <View style={s.codeBadge}>
                      <Text style={s.codeBadgeTxt}>{company.companyId}</Text>
                    </View>
                  )}
                  <View
                    style={[
                      s.typeBadge,
                      company?.companyType === 'Individual' && {
                        backgroundColor: '#FEF3C7',
                        borderColor: '#FDE68A',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        s.typeBadgeTxt,
                        company?.companyType === 'Individual' && { color: '#D97706' },
                      ]}
                    >
                      {company?.companyType || 'Company'}
                    </Text>
                  </View>
                </View>
                <Text style={s.heroName} numberOfLines={2}>
                  {company?.name || 'Client Company'}
                </Text>
                <Text style={s.heroMeta} numberOfLines={1}>
                  {[company?.industry, company?.city, company?.state].filter(Boolean).join(' • ') ||
                    'Client Profile & Financials'}
                </Text>
              </View>
            </View>

            {(company?.phone || company?.email || company?.website) && (
              <View style={s.cardActionsRow}>
                {!!company?.phone && (
                  <TouchableOpacity
                    style={[s.cardActionBtn, { backgroundColor: '#E3F7EB' }]}
                    onPress={() => Linking.openURL(`tel:${company.phone}`)}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="call-outline" size={14} color="#059669" />
                    <Text style={[s.cardActionTxt, { color: '#059669' }]}>Call</Text>
                  </TouchableOpacity>
                )}
                {!!company?.email && (
                  <TouchableOpacity
                    style={[s.cardActionBtn, { backgroundColor: '#EFF6FF' }]}
                    onPress={() => Linking.openURL(`mailto:${company.email}`)}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="mail-outline" size={14} color="#2563EB" />
                    <Text style={[s.cardActionTxt, { color: '#2563EB' }]}>Email</Text>
                  </TouchableOpacity>
                )}
                {!!company?.website && (
                  <TouchableOpacity
                    style={[s.cardActionBtn, { backgroundColor: '#F3E8FF' }]}
                    onPress={() => {
                      const u = company.website!.startsWith('http')
                        ? company.website!
                        : `https://${company.website}`;
                      Linking.openURL(u);
                    }}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="globe-outline" size={14} color="#7C3AED" />
                    <Text style={[s.cardActionTxt, { color: '#7C3AED' }]}>Website</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>

          {/* 2x2 KPI Stats Grid */}
          <View style={s.statsGrid}>
            {[
              {
                label: 'Agreed Revenue',
                value: formatINR(financials?.totalAgreedAmount ?? metrics?.revenue),
                icon: 'cash-outline',
                color: '#428DFF',
                bgColor: '#EAF2FF',
              },
              {
                label: 'Total Paid',
                value: formatINR(financials?.totalPaid),
                icon: 'checkmark-circle-outline',
                color: '#10B981',
                bgColor: '#E6FAEE',
              },
              {
                label: 'Total Projects',
                value: metrics?.totalProjects ?? projectsTotal,
                icon: 'briefcase-outline',
                color: '#6366F1',
                bgColor: '#EEF2FF',
              },
              {
                label: 'Total Tasks',
                value: metrics?.totalTasks ?? 0,
                icon: 'list-outline',
                color: '#FFA05D',
                bgColor: '#FFF5E6',
              },
            ].map((item, i) => (
              <View key={i} style={[s.statCard, { width: CARD_W }, Shadow.sm]}>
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
              </View>
            ))}
          </View>

          {/* Segmented Section Tabs (matching Expenses & Attendance) */}
          <View style={s.adminTabRow}>
            {(
              [
                { key: 'overview', label: 'Overview', icon: 'analytics-outline' },
                { key: 'projects', label: `Projects (${projectsTotal})`, icon: 'briefcase-outline' },
                { key: 'receipts', label: `Receipts (${financials?.receipts?.length || 0})`, icon: 'receipt-outline' },
                { key: 'quotations', label: `Quotes (${quotations.length})`, icon: 'document-text-outline' },
              ] as const
            ).map((t) => {
              const active = activeTab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  style={[s.adminTabBtn, active && s.adminTabBtnActive]}
                  onPress={() => setActiveTab(t.key)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[s.adminTabTxt, active && s.adminTabTxtActive]}
                    numberOfLines={1}
                  >
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* TAB: OVERVIEW */}
          {activeTab === 'overview' && (
            <>
              {/* Payment Progress Card */}
              <View style={[s.sectionCard, Shadow.sm]}>
                <View style={s.cardHeaderRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={[s.miniIconBox, { backgroundColor: '#EAF2FF' }]}>
                      <Ionicons name="wallet-outline" size={16} color={Colors.primary} />
                    </View>
                    <Text style={s.cardHeading}>Payment Overview</Text>
                  </View>
                  <View style={s.pctBadgePill}>
                    <Text style={s.pctBadge}>{paidPct}% Collected</Text>
                  </View>
                </View>

                <View style={s.progressTrack}>
                  <View style={[s.progressFill, { width: `${paidPct}%` }]} />
                </View>

                <View style={s.detailInfoGrid}>
                  <View style={s.detailInfoItem}>
                    <Text style={s.detailInfoLabel}>AGREED</Text>
                    <Text style={s.detailInfoValue}>{formatINR(financials?.totalAgreedAmount)}</Text>
                  </View>
                  <View style={s.detailInfoItem}>
                    <Text style={s.detailInfoLabel}>PAID</Text>
                    <Text style={[s.detailInfoValue, { color: '#059669' }]}>
                      {formatINR(financials?.totalPaid)}
                    </Text>
                  </View>
                  <View style={s.detailInfoItem}>
                    <Text style={s.detailInfoLabel}>BALANCE</Text>
                    <Text style={[s.detailInfoValue, { color: '#DC2626' }]}>
                      {formatINR(financials?.balanceAmount)}
                    </Text>
                  </View>
                </View>

                {!!metrics?.totalTime && (
                  <View style={s.timeLineRow}>
                    <Ionicons name="time-outline" size={14} color={Colors.gray500} />
                    <Text style={s.timeLine}>Total Logged Time: {metrics.totalTime}</Text>
                  </View>
                )}
              </View>

              {/* About Company */}
              <View style={[s.sectionCard, Shadow.sm]}>
                <View style={[s.cardHeaderRow, { marginBottom: 10 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={[s.miniIconBox, { backgroundColor: '#EEF2FF' }]}>
                      <Ionicons name="business-outline" size={16} color="#4F46E5" />
                    </View>
                    <Text style={s.cardHeading}>About Company</Text>
                  </View>
                </View>
                {[
                  { icon: 'mail-outline', label: 'Email', val: company?.email },
                  { icon: 'call-outline', label: 'Phone', val: company?.phone },
                  { icon: 'phone-portrait-outline', label: 'Alt. Phone', val: company?.alternatePhone },
                  { icon: 'globe-outline', label: 'Website', val: company?.website },
                  { icon: 'document-outline', label: 'GST Number', val: company?.gstNumber },
                  { icon: 'card-outline', label: 'PAN Number', val: company?.panNumber },
                  {
                    icon: 'location-outline',
                    label: 'Address',
                    val: [
                      company?.addressLine1,
                      company?.addressLine2,
                      company?.city,
                      company?.state,
                      company?.country,
                      company?.pincode,
                    ]
                      .filter(Boolean)
                      .join(', '),
                  },
                ]
                  .filter((r) => !!r.val)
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

              {/* Contact Person */}
              {(company?.contactPersonName ||
                company?.contactPersonEmail ||
                company?.contactPersonPhone) && (
                <View style={[s.sectionCard, Shadow.sm]}>
                  <View style={[s.cardHeaderRow, { marginBottom: 10 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={[s.miniIconBox, { backgroundColor: '#E6FAEE' }]}>
                        <Ionicons name="person-outline" size={16} color="#059669" />
                      </View>
                      <Text style={s.cardHeading}>Primary Contact Person</Text>
                    </View>
                  </View>
                  {[
                    { icon: 'person-circle-outline', label: 'Name', val: company?.contactPersonName },
                    { icon: 'ribbon-outline', label: 'Designation', val: company?.designation },
                    { icon: 'mail-outline', label: 'Email', val: company?.contactPersonEmail },
                    { icon: 'call-outline', label: 'Phone', val: company?.contactPersonPhone },
                  ]
                    .filter((r) => !!r.val)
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
            </>
          )}

          {/* TAB: PROJECTS */}
          {activeTab === 'projects' && (
            <>
              <View style={s.listHeaderRow}>
                <Text style={s.listSectionTitle}>Associated Projects</Text>
                <Text style={s.listCountText}>{projectsList.length} records</Text>
              </View>

              {projectsList.length === 0 ? (
                <View style={s.emptyStateBox}>
                  <View style={s.emptyIconCircle}>
                    <Ionicons name="briefcase-outline" size={30} color="#94A3B8" />
                  </View>
                  <Text style={s.emptyTitle}>No Associated Projects</Text>
                  <Text style={s.emptySub}>Projects linked to this client company will appear here.</Text>
                </View>
              ) : (
                projectsList.map((proj) => {
                  const agreed = proj.paymentDetails?.totalAgreedAmount ?? proj.projectValue ?? 0;
                  const paid = proj.paymentDetails?.paidAmount ?? 0;
                  const bal = proj.paymentDetails?.balanceAmount ?? Math.max(0, agreed - paid);
                  return (
                    <View key={proj._id} style={[s.sectionCard, Shadow.sm]}>
                      <View style={s.cardHeaderRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                          <View style={[s.miniIconBox, { backgroundColor: '#EAF2FF', width: 38, height: 38 }]}>
                            <Ionicons name="folder-open-outline" size={18} color={Colors.primary} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={s.itemTitle} numberOfLines={1}>{proj.name}</Text>
                            {!!proj.projectType && (
                              <Text style={s.itemSub}>{proj.projectType}</Text>
                            )}
                          </View>
                        </View>
                        <TouchableOpacity
                          style={s.statusPill}
                          disabled={!canEditProject}
                          onPress={() => setStatusModalProject(proj)}
                        >
                          <Text style={s.statusPillTxt}>
                            {(proj.status || 'in_progress').replace(/_/g, ' ').toUpperCase()}
                          </Text>
                          {canEditProject && (
                            <Ionicons name="chevron-down" size={11} color={Colors.primary} />
                          )}
                        </TouchableOpacity>
                      </View>

                      <View style={[s.detailInfoGrid, { marginTop: 8, marginBottom: 0 }]}>
                        <View style={s.detailInfoItem}>
                          <Text style={s.detailInfoLabel}>VALUE</Text>
                          <Text style={s.detailInfoValue}>{formatINR(agreed)}</Text>
                        </View>
                        <View style={s.detailInfoItem}>
                          <Text style={s.detailInfoLabel}>PAID</Text>
                          <Text style={[s.detailInfoValue, { color: '#059669' }]}>{formatINR(paid)}</Text>
                        </View>
                        <View style={s.detailInfoItem}>
                          <Text style={s.detailInfoLabel}>BALANCE</Text>
                          <Text style={[s.detailInfoValue, { color: '#DC2626' }]}>{formatINR(bal)}</Text>
                        </View>
                      </View>

                      {Array.isArray(proj.documents) && proj.documents.length > 0 && (
                        <View style={{ marginTop: 10, gap: 6 }}>
                          {proj.documents.map((doc: any, di: number) => (
                            <TouchableOpacity
                              key={di}
                              style={s.docChip}
                              onPress={() => {
                                const url = resolveMediaUrl(doc.url);
                                if (url) Linking.openURL(url);
                              }}
                            >
                              <Ionicons name="document-attach-outline" size={14} color={Colors.primary} />
                              <Text style={s.docChipTxt} numberOfLines={1}>
                                {doc.name || 'Document'}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}

                      {canEditProject && (
                        <View style={s.cardActionsRow}>
                          <TouchableOpacity
                            style={[s.cardActionBtn, { backgroundColor: '#EFF6FF' }]}
                            onPress={() => setStatusModalProject(proj)}
                          >
                            <Ionicons name="sync-outline" size={14} color="#2563EB" />
                            <Text style={[s.cardActionTxt, { color: '#2563EB' }]}>Status</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[s.cardActionBtn, { backgroundColor: '#E3F7EB' }]}
                            onPress={() => openPaymentModal(proj)}
                          >
                            <Ionicons name="cash-outline" size={14} color="#059669" />
                            <Text style={[s.cardActionTxt, { color: '#059669' }]}>Record Payment</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </>
          )}

          {/* TAB: RECEIPTS */}
          {activeTab === 'receipts' && (
            <>
              <View style={s.listHeaderRow}>
                <Text style={s.listSectionTitle}>Payment Receipts</Text>
                <Text style={s.listCountText}>{financials?.receipts?.length || 0} records</Text>
              </View>

              {!financials?.receipts || financials.receipts.length === 0 ? (
                <View style={s.emptyStateBox}>
                  <View style={s.emptyIconCircle}>
                    <Ionicons name="receipt-outline" size={30} color="#94A3B8" />
                  </View>
                  <Text style={s.emptyTitle}>No Payment Receipts</Text>
                  <Text style={s.emptySub}>Recorded project payments will appear here.</Text>
                </View>
              ) : (
                financials.receipts.map((rcp, idx) => (
                  <View key={rcp.receiptNo || idx} style={[s.sectionCard, Shadow.sm]}>
                    <View style={s.cardHeaderRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        <View style={[s.miniIconBox, { backgroundColor: '#E6FAEE', width: 38, height: 38 }]}>
                          <Ionicons name="receipt-outline" size={18} color="#059669" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={s.itemTitle}>{rcp.receiptNo}</Text>
                          {!!rcp.projectName && <Text style={s.itemSub}>{rcp.projectName}</Text>}
                        </View>
                      </View>
                      <Text style={[s.receiptAmt, { color: '#059669' }]}>
                        {formatINR(rcp.amount)}
                      </Text>
                    </View>
                    <View style={s.receiptMeta}>
                      <Text style={s.metaSmall}>
                        {rcp.paymentMode} {rcp.referenceNo ? `• ${rcp.referenceNo}` : ''}
                      </Text>
                      <Text style={s.metaSmall}>
                        {rcp.date ? new Date(rcp.date).toLocaleDateString() : ''}
                      </Text>
                    </View>
                    {!!rcp.notes && <Text style={[s.metaSmall, { marginTop: 4 }]}>{rcp.notes}</Text>}
                  </View>
                ))
              )}
            </>
          )}

          {/* TAB: QUOTATIONS */}
          {activeTab === 'quotations' && (
            <>
              <View style={s.listHeaderRow}>
                <Text style={s.listSectionTitle}>Company Quotations</Text>
                {canCreateQuotation && (
                  <TouchableOpacity style={s.inlineAddPill} onPress={openCreateQuotation}>
                    <Ionicons name="add" size={15} color={Colors.primary} />
                    <Text style={s.inlineAddPillTxt}>New Quotation</Text>
                  </TouchableOpacity>
                )}
              </View>

              {quotations.length === 0 ? (
                <View style={s.emptyStateBox}>
                  <View style={s.emptyIconCircle}>
                    <Ionicons name="document-text-outline" size={30} color="#94A3B8" />
                  </View>
                  <Text style={s.emptyTitle}>No Quotations Yet</Text>
                  <Text style={s.emptySub}>Create a quotation to send pricing proposals to this client.</Text>
                </View>
              ) : (
                quotations.map((q) => (
                  <View key={q._id} style={[s.sectionCard, Shadow.sm]}>
                    <View style={s.cardHeaderRow}>
                      <View style={{ flex: 1 }}>
                        <View style={s.codeBadge}>
                          <Text style={s.codeBadgeTxt}>{q.quotationNo}</Text>
                        </View>
                        <Text style={[s.itemTitle, { marginTop: 4 }]}>{q.subject}</Text>
                      </View>
                      <TouchableOpacity
                        style={s.statusPill}
                        disabled={!canChangeQuotationStatus}
                        onPress={() => {
                          setQStatusTarget(q);
                          setQStatusReason('');
                        }}
                      >
                        <Text style={s.statusPillTxt}>{(q.status || 'Draft').toUpperCase()}</Text>
                        {canChangeQuotationStatus && (
                          <Ionicons name="chevron-down" size={11} color={Colors.primary} />
                        )}
                      </TouchableOpacity>
                    </View>

                    <View style={[s.detailInfoGrid, { marginTop: 8, marginBottom: 0 }]}>
                      <View style={s.detailInfoItem}>
                        <Text style={s.detailInfoLabel}>SUBTOTAL</Text>
                        <Text style={s.detailInfoValue}>{formatINR(q.subtotal)}</Text>
                      </View>
                      <View style={s.detailInfoItem}>
                        <Text style={s.detailInfoLabel}>TAX ({q.taxRate ?? 0}%)</Text>
                        <Text style={s.detailInfoValue}>{formatINR(q.taxAmount)}</Text>
                      </View>
                      <View style={s.detailInfoItem}>
                        <Text style={s.detailInfoLabel}>TOTAL</Text>
                        <Text style={[s.detailInfoValue, { color: Colors.primary }]}>
                          {formatINR(q.totalAmount)}
                        </Text>
                      </View>
                    </View>

                    {(canEditQuotation || canChangeQuotationStatus) && (
                      <View style={s.cardActionsRow}>
                        {canChangeQuotationStatus && (
                          <TouchableOpacity
                            style={[s.cardActionBtn, { backgroundColor: '#FEF3C7' }]}
                            onPress={() => {
                              setQStatusTarget(q);
                              setQStatusReason('');
                            }}
                          >
                            <Ionicons name="flag-outline" size={14} color="#D97706" />
                            <Text style={[s.cardActionTxt, { color: '#D97706' }]}>Status</Text>
                          </TouchableOpacity>
                        )}
                        {canEditQuotation && (
                          <TouchableOpacity
                            style={[s.cardActionBtn, { backgroundColor: '#EFF6FF' }]}
                            onPress={() => openEditQuotation(q)}
                          >
                            <Ionicons name="pencil-outline" size={14} color="#2563EB" />
                            <Text style={[s.cardActionTxt, { color: '#2563EB' }]}>Edit Quote</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>
                ))
              )}
            </>
          )}

          <View style={{ height: 110 }} />
        </ScrollView>
      )}

      {/* Project Status Bottom Sheet */}
      <Modal
        visible={Boolean(statusModalProject)}
        transparent
        animationType="slide"
        onRequestClose={() => setStatusModalProject(null)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View>
                <Text style={s.modalTitle}>Update Project Status</Text>
                <Text style={s.modalSub}>{statusModalProject?.name || 'Select status'}</Text>
              </View>
              <TouchableOpacity onPress={() => setStatusModalProject(null)} style={s.modalClose}>
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>
            <View style={{ gap: 8, marginBottom: 20 }}>
              {PROJECT_STATUSES.map((st) => {
                const isCurr = statusModalProject?.status === st;
                return (
                  <TouchableOpacity
                    key={st}
                    style={[s.optionRow, isCurr && s.optionRowActive]}
                    disabled={statusUpdating}
                    onPress={() => handleChangeProjectStatus(st)}
                  >
                    <Text style={[s.optionTxt, isCurr && { color: Colors.primary }]}>
                      {st.replace(/_/g, ' ').toUpperCase()}
                    </Text>
                    {isCurr && <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* Record Project Payment Bottom Sheet */}
      <Modal
        visible={Boolean(paymentModalProject)}
        transparent
        animationType="slide"
        onRequestClose={() => setPaymentModalProject(null)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.modalTitle}>Record Project Payment</Text>
                <Text style={s.modalSub} numberOfLines={1}>{paymentModalProject?.name}</Text>
              </View>
              <TouchableOpacity onPress={() => setPaymentModalProject(null)} style={s.modalClose}>
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={s.fieldLabel}>Total Agreed Amount (₹)</Text>
              <TextInput
                style={s.textInput}
                keyboardType="numeric"
                placeholder="e.g. 150000"
                placeholderTextColor="#A4A4AD"
                value={payAgreed}
                onChangeText={setPayAgreed}
              />

              <Text style={s.fieldLabel}>Payment Amount (₹) *</Text>
              <TextInput
                style={s.textInput}
                keyboardType="numeric"
                placeholder="e.g. 50000"
                placeholderTextColor="#A4A4AD"
                value={payAmount}
                onChangeText={setPayAmount}
              />

              <Text style={s.fieldLabel}>Payment Mode</Text>
              <TextInput
                style={s.textInput}
                placeholder="Bank Transfer"
                placeholderTextColor="#A4A4AD"
                value={payMode}
                onChangeText={setPayMode}
              />

              <Text style={s.fieldLabel}>Reference / UTR No</Text>
              <TextInput
                style={s.textInput}
                placeholder="e.g. NEFT998811"
                placeholderTextColor="#A4A4AD"
                value={payRef}
                onChangeText={setPayRef}
              />

              <Text style={s.fieldLabel}>Notes</Text>
              <TextInput
                style={s.textInput}
                placeholder="Optional milestone notes"
                placeholderTextColor="#A4A4AD"
                value={payNotes}
                onChangeText={setPayNotes}
              />

              <View style={s.modalActions}>
                <TouchableOpacity
                  style={s.modalCancelBtn}
                  onPress={() => setPaymentModalProject(null)}
                  disabled={paySaving}
                >
                  <Text style={s.modalCancelTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.modalSubmitBtn}
                  onPress={handleRecordPayment}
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

      {/* Create / Edit Quotation Bottom Sheet */}
      <Modal
        visible={quotationModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setQuotationModalVisible(false)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View>
                <Text style={s.modalTitle}>
                  {editingQuotation ? 'Edit Quotation' : 'New Quotation'}
                </Text>
                <Text style={s.modalSub}>Enter quotation items and tax summary</Text>
              </View>
              <TouchableOpacity onPress={() => setQuotationModalVisible(false)} style={s.modalClose}>
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={s.fieldLabel}>Quotation Number</Text>
              <TextInput style={s.textInput} value={qNo} onChangeText={setQNo} placeholderTextColor="#A4A4AD" />

              <Text style={s.fieldLabel}>Subject *</Text>
              <TextInput
                style={s.textInput}
                placeholder="Annual Support Quotation"
                placeholderTextColor="#A4A4AD"
                value={qSubject}
                onChangeText={setQSubject}
              />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.fieldLabel}>Date (YYYY-MM-DD)</Text>
                  <TextInput style={s.textInput} value={qDate} onChangeText={setQDate} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.fieldLabel}>Valid Until</Text>
                  <TextInput style={s.textInput} value={qValidUntil} onChangeText={setQValidUntil} />
                </View>
              </View>

              <Text style={s.fieldLabel}>Line Item Description *</Text>
              <TextInput
                style={s.textInput}
                placeholder="e.g. Web Portal Maintenance"
                placeholderTextColor="#A4A4AD"
                value={qItemDesc}
                onChangeText={setQItemDesc}
              />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.fieldLabel}>Qty</Text>
                  <TextInput
                    style={s.textInput}
                    keyboardType="numeric"
                    value={qItemQty}
                    onChangeText={setQItemQty}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.fieldLabel}>Rate (₹) *</Text>
                  <TextInput
                    style={s.textInput}
                    keyboardType="numeric"
                    value={qItemRate}
                    onChangeText={setQItemRate}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.fieldLabel}>Tax (%)</Text>
                  <TextInput
                    style={s.textInput}
                    keyboardType="numeric"
                    value={qTaxRate}
                    onChangeText={setQTaxRate}
                  />
                </View>
              </View>

              <Text style={s.fieldLabel}>Notes</Text>
              <TextInput style={s.textInput} value={qNotes} onChangeText={setQNotes} />

              <View style={s.modalActions}>
                <TouchableOpacity
                  style={s.modalCancelBtn}
                  onPress={() => setQuotationModalVisible(false)}
                  disabled={qSaving}
                >
                  <Text style={s.modalCancelTxt}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.modalSubmitBtn}
                  onPress={handleSaveQuotation}
                  disabled={qSaving}
                >
                  {qSaving ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={s.modalSubmitTxt}>Save Quotation</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Quotation Status Bottom Sheet */}
      <Modal
        visible={Boolean(qStatusTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => setQStatusTarget(null)}
      >
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <View style={s.modalHeader}>
              <View>
                <Text style={s.modalTitle}>Change Quotation Status</Text>
                <Text style={s.modalSub}>{qStatusTarget?.quotationNo}</Text>
              </View>
              <TouchableOpacity onPress={() => setQStatusTarget(null)} style={s.modalClose}>
                <Ionicons name="close" size={20} color={Colors.gray600} />
              </TouchableOpacity>
            </View>

            <Text style={s.fieldLabel}>Reason (Optional)</Text>
            <TextInput
              style={s.textInput}
              placeholder="e.g. Client approved via email"
              placeholderTextColor="#A4A4AD"
              value={qStatusReason}
              onChangeText={setQStatusReason}
            />
            <View style={{ gap: 8, marginTop: 12, marginBottom: 24 }}>
              {QUOTATION_STATUSES.map((st) => {
                const isCurr = qStatusTarget?.status === st;
                return (
                  <TouchableOpacity
                    key={st}
                    style={[s.optionRow, isCurr && s.optionRowActive]}
                    onPress={() => handleUpdateQuotationStatus(st)}
                  >
                    <Text style={[s.optionTxt, isCurr && { color: Colors.primary }]}>{st}</Text>
                    {isCurr && <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />}
                  </TouchableOpacity>
                );
              })}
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
    textAlign: 'center',
    marginHorizontal: 8,
  },
  headerAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingVertical: 6,
    paddingHorizontal: 12,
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

  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingTxt: { marginTop: 10, fontSize: Typography.fontSize.sm, color: Colors.gray500 },
  scroll: { flex: 1, marginTop: -24 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 12 },

  heroCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroLogo: {
    width: 54,
    height: 54,
    borderRadius: 14,
    backgroundColor: '#EAF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  heroInitials: { fontSize: 18, fontWeight: '800', color: Colors.primary },
  badgeLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  codeBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  codeBadgeTxt: { fontSize: 10, fontWeight: '800', color: Colors.gray600 },
  typeBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  typeBadgeTxt: { fontSize: 10, fontWeight: '700', color: Colors.primary },
  heroName: { fontSize: 16, fontWeight: '800', color: Colors.gray900 },
  heroMeta: { fontSize: 12, color: Colors.gray500, marginTop: 2 },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  statCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E4E4E7',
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
  statLabel: { fontSize: 10, fontWeight: '600', color: '#45556C', marginBottom: 3 },
  statValue: { fontSize: 16, fontWeight: '700', color: '#163E57', letterSpacing: -0.3 },

  adminTabRow: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    padding: 4,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E4E4E7',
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
  inlineAddPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  inlineAddPillTxt: { fontSize: 11, fontWeight: '700', color: Colors.primary },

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
  detailInfoGrid: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  detailInfoItem: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  detailInfoLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: Colors.gray500,
    letterSpacing: 0.4,
    marginBottom: 3,
  },
  detailInfoValue: { fontSize: 13, fontWeight: '700', color: Colors.gray900 },
  timeLineRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  timeLine: { fontSize: 12, color: Colors.gray600, fontWeight: '600' },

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

  itemTitle: { fontSize: 14, fontWeight: '700', color: Colors.gray900 },
  itemSub: { fontSize: 12, color: Colors.gray500, marginTop: 1 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  statusPillTxt: { fontSize: 10, fontWeight: '800', color: Colors.primary },
  docChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  docChipTxt: { fontSize: 12, color: Colors.primary, fontWeight: '600', flex: 1 },

  cardActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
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
    height: 34,
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: Radius.md,
  },
  cardActionTxt: { fontSize: 12, fontWeight: '700' },

  receiptAmt: { fontSize: 15, fontWeight: '800' },
  receiptMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  metaSmall: { fontSize: 12, color: Colors.gray500 },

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

  // Bottom-Sheet Modals (matching Expenses & Employees)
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
