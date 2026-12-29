// All style sheets, in the order the browser reads them: later files win over earlier ones.
import app from './app.css';
import board from './board.css';
import household from './household.css';
import cameras from './cameras.css';
import editor from './editor.css';
import house from './house.css';
import lighting from './lighting.css';
import floors from './floors.css';
import weather from './weather.css';
import settings from './settings.css';
import close from './close.css';
import twin from './twin.css';
import connect3 from './connect3.css';
import visibility from './visibility.css';
import mobile from './mobile.css';
import captain from './captain.css';
import tablet from './tablet.css';

export default [app, board, household, cameras, editor, house, lighting, floors, weather, settings, close, twin, connect3, visibility, mobile, captain, tablet].join('\n');
