import { registerRootComponent } from 'expo';

import { App } from './src/App';
import { keepOffline } from './src/data/offline';

keepOffline();
registerRootComponent(App);
