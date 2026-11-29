import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useT } from '@/i18n';
import { useColors } from '@/ui/theme';

const ICONS = {
  today: 'today',
  recipes: 'restaurant',
  progress: 'trending-down',
  settings: 'settings',
} as const;

export default function TabsLayout() {
  const t = useT();
  const c = useColors();
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border, minHeight: 60 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        sceneStyle: { backgroundColor: c.bg },
        tabBarIcon: ({ color, size, focused }) => {
          const name = ICONS[route.name as keyof typeof ICONS] ?? 'ellipse';
          return (
            <Ionicons
              name={focused ? name : (`${name}-outline` as const)}
              size={size}
              color={color as string}
            />
          );
        },
      })}
    >
      <Tabs.Screen
        name="today"
        options={{ title: t('tabs.today'), tabBarButtonTestID: 'tab-today' }}
      />
      <Tabs.Screen
        name="recipes"
        options={{ title: t('tabs.recipes'), tabBarButtonTestID: 'tab-recipes' }}
      />
      <Tabs.Screen
        name="progress"
        options={{ title: t('tabs.progress'), tabBarButtonTestID: 'tab-progress' }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: t('tabs.settings'), tabBarButtonTestID: 'tab-settings' }}
      />
    </Tabs>
  );
}
