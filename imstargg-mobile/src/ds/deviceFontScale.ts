import { useWindowDimensions } from "react-native";

export const useDeviceFontScale = () => useWindowDimensions().fontScale;
