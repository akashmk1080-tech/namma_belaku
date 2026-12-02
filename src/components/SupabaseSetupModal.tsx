import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { showAlert } from '../utils/alert';

const Alert = { alert: showAlert };
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../theme/colors';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../services/supabase';
import { SUPABASE_SQL_SCHEMA } from '../services/issuesService';
import { X, Database, Check, Copy } from 'lucide-react-native';

interface SupabaseSetupModalProps {
  visible: boolean;
  onClose: () => void;
}

export const SupabaseSetupModal: React.FC<SupabaseSetupModalProps> = ({
  visible,
  onClose,
}) => {
  const handleCopySchema = () => {
    Alert.alert(
      'SQL Schema Ready',
      'You can run this SQL script in Supabase Dashboard -> SQL Editor to initialize the "issues" table with Row Level Security (RLS).'
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false}>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <X size={22} color={Colors.slate700} />
          </TouchableOpacity>
          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle}>Supabase & Clerk Integration</Text>
            <Text style={styles.headerSubtitle}>Database Status & SQL Schema</Text>
          </View>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
          {/* Status Box */}
          <View style={styles.statusBox}>
            <View style={styles.statusRow}>
              <Database size={20} color={Colors.emerald600} />
              <Text style={styles.statusTitle}>Supabase Connected</Text>
            </View>
            <Text style={styles.statusSub}>
              Configured with your project URL & Anon Key.
            </Text>
            <View style={styles.urlBox}>
              <Text style={styles.urlLabel}>SUPABASE URL:</Text>
              <Text style={styles.urlValue} numberOfLines={1}>
                {SUPABASE_URL}
              </Text>
            </View>
          </View>

          {/* Integration Instructions */}
          <Text style={styles.sectionTitle}>HOW CLERK & SUPABASE TALK</Text>
          <View style={styles.instructionCard}>
            <Text style={styles.instructionText}>
              1. Citizen logs in via <Text style={{ fontWeight: '700' }}>Clerk</Text>.
            </Text>
            <Text style={styles.instructionText}>
              2. When saving/fetching issues, Clerk's session token is forwarded to Supabase in the <Text style={{ fontFamily: 'monospace' }}>Authorization: Bearer &lt;token&gt;</Text> header.
            </Text>
            <Text style={styles.instructionText}>
              3. The app gracefully falls back to local storage if the remote table is still being created.
            </Text>
          </View>

          {/* SQL Script View */}
          <View style={styles.sqlHeader}>
            <Text style={styles.sectionTitle}>SUPABASE SQL TABLE CREATION</Text>
            <TouchableOpacity style={styles.copyBtn} onPress={handleCopySchema}>
              <Copy size={14} color={Colors.blue700} />
              <Text style={styles.copyBtnText}>Copy Schema</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.sqlCard}>
            <ScrollView horizontal style={styles.horizontalScroll}>
              <Text style={styles.sqlCode}>{SUPABASE_SQL_SCHEMA}</Text>
            </ScrollView>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.slate50,
  },
  header: {
    backgroundColor: Colors.white,
    paddingTop: 18,
    paddingBottom: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: Colors.slate200,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.slate100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.slate900,
  },
  headerSubtitle: {
    fontSize: 11,
    color: Colors.slate500,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  statusBox: {
    backgroundColor: Colors.emerald50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.emerald200,
    padding: 16,
    marginBottom: 20,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  statusTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.emerald700,
  },
  statusSub: {
    fontSize: 12,
    color: Colors.slate600,
    marginBottom: 10,
  },
  urlBox: {
    backgroundColor: Colors.white,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.emerald200,
  },
  urlLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.slate400,
  },
  urlValue: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.slate800,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.slate500,
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  instructionCard: {
    backgroundColor: Colors.white,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.slate200,
    gap: 8,
    marginBottom: 20,
  },
  instructionText: {
    fontSize: 13,
    color: Colors.slate700,
    lineHeight: 18,
  },
  sqlHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.blue50,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.blue200,
  },
  copyBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.blue700,
  },
  sqlCard: {
    backgroundColor: Colors.slate900,
    borderRadius: 12,
    padding: 14,
  },
  horizontalScroll: {
    flexDirection: 'row',
  },
  sqlCode: {
    fontFamily: 'monospace',
    color: '#38BDF8',
    fontSize: 11,
    lineHeight: 16,
  },
});
