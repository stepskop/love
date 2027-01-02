import { Picker } from '@react-native-picker/picker';
import { useId } from 'react';
import { ActionSheetIOS, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from './Icon';
import { Labelled } from './Labelled';
import { labelOf, type SelectProps } from './Select.shared';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';
import { radius, size, space } from './tokens';

/** For five or more options, or a list that can grow. Opens the phone's own list. */
export function Select<T extends string>({ label, hint, error, hideLabel, value, options, onChange, disabled = false, children }: SelectProps<T>) {
  const id = useId();
  const styles = useStyles();
  const { mode } = useTheme();
  const shown = labelOf(options, value);

  const openList = () => {
    const cancel = options.length;
    ActionSheetIOS.showActionSheetWithOptions(
      { title: label, options: [...options.map((option) => option.label), 'Cancel'], cancelButtonIndex: cancel, userInterfaceStyle: mode },
      (index) => {
        const option = options[index];
        if (option) onChange(option.value);
      },
    );
  };

  const field = children ?? (
    <View style={[styles.field, error !== undefined && styles.wrong, disabled && styles.disabled]}>
      <Text type="bodyStrong" numberOfLines={1} style={styles.value}>
        {shown}
      </Text>
      <Icon name="open" color="inkMuted" />
    </View>
  );
  return (
    <Labelled id={id} label={label} hint={hint} error={error} hideLabel={hideLabel}>
      {Platform.OS === 'ios' ? (
        <Pressable role="button" aria-label={`${label}, ${shown}`} accessibilityHint={error ?? hint} disabled={disabled} onPress={openList}>
          {field}
        </Pressable>
      ) : (
        <View>
          {field}
          {/* Android opens its list only from its own control, so that one lies over ours, unseen. */}
          <Picker
            style={[StyleSheet.absoluteFill, styles.unseen]}
            selectedValue={value}
            onValueChange={(next) => onChange(next)}
            enabled={!disabled}
            prompt={label}
            accessibilityLabel={`${label}, ${shown}`}
          >
            {options.map((option) => (
              <Picker.Item key={option.value} label={option.label} value={option.value} />
            ))}
          </Picker>
        </View>
      )}
    </Labelled>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  field: {
    minHeight: size.control,
    paddingHorizontal: space[14],
    borderRadius: radius.field,
    backgroundColor: colors.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[8],
  },
  wrong: { borderWidth: 1, paddingHorizontal: space[14] - 1, borderColor: colors.loss },
  value: { flex: 1 },
  disabled: { opacity: 0.6 },
  unseen: { opacity: 0, height: '100%' },
}));
