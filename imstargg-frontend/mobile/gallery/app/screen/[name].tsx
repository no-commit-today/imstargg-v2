import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { SCREENS } from "../../specimens/screens";

/** 화면 전체에 견본 하나만 놓는다. */
export default function ScreenSpecimen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  return (
    <View testID={`screen/${name}`} style={styles.screen}>
      {SCREENS[name]}
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
