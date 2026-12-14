import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Shadow } from '../tokens';

export interface KpiStatCardProps {
  label: string;
  value: string | number;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
  bgColor: string;
  valueColor?: string;
  width?: number | string;
  selected?: boolean;
  showChevron?: boolean;
  valueFirst?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export const KpiStatCard: React.FC<KpiStatCardProps> = ({
  label,
  value,
  icon,
  color,
  bgColor,
  valueColor,
  width,
  selected = false,
  showChevron = false,
  valueFirst = false,
  onPress,
  style,
}) => {
  const Container: any = onPress ? TouchableOpacity : View;

  return (
    <Container
      {...(onPress ? { onPress, activeOpacity: 0.82 } : {})}
      style={[
        s.card,
        Shadow.sm,
        width !== undefined ? { width: width as any } : null,
        selected && s.cardSelected,
        style,
      ]}
    >
      {/* Subtle right-side pastel bubble matching KPI card UI */}
      <View
        pointerEvents="none"
        style={[s.rightBubble, { backgroundColor: color }]}
      />

      <View style={[s.iconBox, { backgroundColor: bgColor }]}>
        <Ionicons name={icon} size={19} color={color} />
      </View>

      <View style={s.content}>
        {valueFirst ? (
          <>
            <Text
              style={[s.value, valueColor ? { color: valueColor } : null]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {value}
            </Text>
            <Text style={s.label} numberOfLines={2}>
              {label}
            </Text>
          </>
        ) : (
          <>
            <Text style={s.label} numberOfLines={1}>
              {label}
            </Text>
            <Text
              style={[s.value, valueColor ? { color: valueColor } : null]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {value}
            </Text>
          </>
        )}
      </View>

      {showChevron && (
        <View style={[s.chevronPill, { backgroundColor: `${color}1A` }]}>
          <Ionicons name="chevron-forward" size={12} color={color} />
        </View>
      )}
    </Container>
  );
};

const s = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ECEBF5',
    overflow: 'hidden',
    position: 'relative',
  },
  cardSelected: {
    borderColor: '#7C3AED',
    backgroundColor: '#F5F3FF',
  },
  rightBubble: {
    position: 'absolute',
    right: -32,
    top: -18,
    width: 108,
    height: 112,
    borderRadius: 56,
    opacity: 0.08,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  label: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.25,
    marginBottom: 2,
  },
  value: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  chevronPill: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
});
