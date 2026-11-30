import { Platform, Text, View } from 'react-native';
import Home from '../screens/home';

export default function Index() {
  if (Platform.OS === 'web') return <Home />;
  return <View style={{ padding: 32 }}><Text>Abre PawFinder en tu navegador para instalar la aplicación web.</Text></View>;
}
