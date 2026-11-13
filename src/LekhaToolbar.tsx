import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { FormatCommand, LekhaToolbarProps } from './types';

export const LekhaToolbar: React.FC<LekhaToolbarProps> = ({ editorRef, style }: LekhaToolbarProps) => {
  const format = (cmd: FormatCommand, val?: string) => {
    editorRef.current?.format(cmd, val);
  };

  return (
    <View style={[styles.toolbarContainer, style]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.toolbarScroll}
      >
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => editorRef.current?.undo()}
          activeOpacity={0.7}
        >
          <Text style={styles.actionBtnText}>? Undo</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => editorRef.current?.redo()}
          activeOpacity={0.7}
        >
          <Text style={styles.actionBtnText}>? Redo</Text>
        </TouchableOpacity>

        <View style={styles.toolDivider} />

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => format('bold')}
          activeOpacity={0.7}
        >
          <Text style={[styles.toolText, { fontWeight: '800' }]}>B</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => format('italic')}
          activeOpacity={0.7}
        >
          <Text style={[styles.toolText, { fontStyle: 'italic', fontWeight: '700' }]}>I</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => format('underline')}
          activeOpacity={0.7}
        >
          <Text style={[styles.toolText, { textDecorationLine: 'underline', fontWeight: '700' }]}>
            U
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => format('strikeThrough')}
          activeOpacity={0.7}
        >
          <Text
            style={[
              styles.toolText,
              { textDecorationLine: 'line-through', fontWeight: '700' },
            ]}
          >
            S
          </Text>
        </TouchableOpacity>

        <View style={styles.toolDivider} />

        <TouchableOpacity
          style={styles.toolBtnBadge}
          onPress={() => format('h1')}
          activeOpacity={0.7}
        >
          <Text style={styles.toolTextBadge}>H1</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolBtnBadge}
          onPress={() => format('h2')}
          activeOpacity={0.7}
        >
          <Text style={styles.toolTextBadge}>H2</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolBtnBadge}
          onPress={() => format('h3')}
          activeOpacity={0.7}
        >
          <Text style={styles.toolTextBadge}>H3</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolBtnBadge}
          onPress={() => format('p')}
          activeOpacity={0.7}
        >
          <Text style={styles.toolTextBadge}>Text</Text>
        </TouchableOpacity>

        <View style={styles.toolDivider} />

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => format('ul')}
          activeOpacity={0.7}
        >
          <Text style={styles.toolText}>� List</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => format('ol')}
          activeOpacity={0.7}
        >
          <Text style={styles.toolText}>1. List</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => format('blockquote')}
          activeOpacity={0.7}
        >
          <Text style={styles.toolText}>� Quote</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.toolBtn}
          onPress={() => format('code')}
          activeOpacity={0.7}
        >
          <Text style={styles.toolText}>{'</>'} Code</Text>
        </TouchableOpacity>

        <View style={styles.toolDivider} />

        <TouchableOpacity
          style={[styles.toolBtn, { backgroundColor: '#fee2e2' }]}
          onPress={() => format('removeFormat')}
          activeOpacity={0.7}
        >
          <Text style={[styles.toolText, { color: '#dc2626', fontWeight: '700' }]}>Tx</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  toolbarContainer: {
    height: 48,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    flexDirection: 'row',
    alignItems: 'center',
  },
  toolbarScroll: {
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 6,
  },
  actionBtn: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  toolBtn: {
    minWidth: 36,
    height: 32,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  toolBtnBadge: {
    minWidth: 36,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: '#e0e7ff',
    borderWidth: 1,
    borderColor: '#c7d2fe',
    justifyContent: 'center',
    alignItems: 'center',
  },
  toolText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1e293b',
  },
  toolTextBadge: {
    fontSize: 12,
    fontWeight: '800',
    color: '#4338ca',
  },
  toolDivider: {
    width: 1,
    height: 22,
    backgroundColor: '#cbd5e1',
    marginHorizontal: 3,
  },
});
