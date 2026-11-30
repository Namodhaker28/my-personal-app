import { Ionicons } from "@expo/vector-icons";
import { useFonts } from "expo-font";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import type { RootTabParamList } from "./src/navigation";
import { TabBarIcon } from "./src/components/TabBarIcon";
import { HomeScreen } from "./src/screens/HomeScreen";
import { MorningFlowScreen } from "./src/screens/MorningFlowScreen";
import { TodoListScreen } from "./src/screens/TodoListScreen";
import { WorkoutPlanScreen } from "./src/screens/WorkoutPlanScreen";
import { colors } from "./src/theme";

const Tab = createBottomTabNavigator<RootTabParamList>();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.sand50,
    card: colors.white,
    text: colors.sand900,
    border: colors.sand200,
    primary: colors.amber600,
  },
};

function Tabs() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 8);
  const sidePad = Math.max(insets.left, insets.right, 8);

  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.amber600,
        tabBarInactiveTintColor: colors.slate400,
        tabBarHideOnKeyboard: true,
        tabBarAllowFontScaling: false,
        tabBarStyle: {
          backgroundColor: colors.white,
          borderTopColor: colors.sand200,
          paddingTop: 6,
          paddingBottom: bottomPad,
          paddingHorizontal: sidePad,
        },
        tabBarItemStyle: {
          flex: 1,
          minWidth: 0,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
        tabBarIconStyle: {
          width: 24,
          height: 24,
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          title: "Today",
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon
              name={focused ? "sunny" : "sunny-outline"}
              color={color}
              focused={focused}
            />
          ),
        }}
      />
      <Tab.Screen
        name="MorningFlow"
        component={MorningFlowScreen}
        options={{
          title: "Morning",
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon
              name={focused ? "cafe" : "cafe-outline"}
              color={color}
              focused={focused}
            />
          ),
        }}
      />
      <Tab.Screen
        name="WorkoutPlan"
        component={WorkoutPlanScreen}
        options={{
          title: "Workout",
          tabBarActiveTintColor: colors.sage600,
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon
              name={focused ? "barbell" : "barbell-outline"}
              color={color}
              focused={focused}
            />
          ),
        }}
      />
      <Tab.Screen
        name="TodoList"
        component={TodoListScreen}
        options={{
          title: "Todos",
          tabBarActiveTintColor: colors.serenity600,
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon
              name={focused ? "checkbox" : "checkbox-outline"}
              color={color}
              focused={focused}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    ...Ionicons.font,
  });

  if (!fontsLoaded) {
    return <View style={{ flex: 1, backgroundColor: colors.sand50 }} />;
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer theme={navTheme}>
        <StatusBar style="dark" />
        <Tabs />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
