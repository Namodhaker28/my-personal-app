import { Text } from "react-native";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { StatusBar } from "expo-status-bar";
import type { RootTabParamList } from "./src/navigation";
import { HomeScreen } from "./src/screens/HomeScreen";
import { MorningFlowScreen } from "./src/screens/MorningFlowScreen";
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

function TabGlyph({
  label,
  color,
}: {
  label: string;
  color: string;
}) {
  return (
    <Text style={{ fontSize: 13, fontWeight: "800", color, lineHeight: 18 }}>
      {label}
    </Text>
  );
}

export default function App() {
  return (
    <NavigationContainer theme={navTheme}>
      <StatusBar style="dark" />
      <Tab.Navigator
        initialRouteName="Home"
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.amber600,
          tabBarInactiveTintColor: colors.slate400,
          tabBarStyle: {
            backgroundColor: colors.white,
            borderTopColor: colors.sand200,
            paddingTop: 4,
          },
          tabBarLabelStyle: {
            fontSize: 12,
            fontWeight: "600",
          },
        }}
      >
        <Tab.Screen
          name="Home"
          component={HomeScreen}
          options={{
            title: "Home",
            tabBarIcon: ({ color }) => <TabGlyph label="◆" color={color} />,
          }}
        />
        <Tab.Screen
          name="MorningFlow"
          component={MorningFlowScreen}
          options={{
            title: "Morning",
            tabBarIcon: ({ color }) => <TabGlyph label="AM" color={color} />,
          }}
        />
        <Tab.Screen
          name="WorkoutPlan"
          component={WorkoutPlanScreen}
          options={{
            title: "Workout",
            tabBarActiveTintColor: colors.sage600,
            tabBarIcon: ({ color }) => <TabGlyph label="WP" color={color} />,
          }}
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
