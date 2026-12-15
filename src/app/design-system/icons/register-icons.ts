import { addIcons } from 'ionicons';
import {
  calendar,
  calendarOutline,
  checkmarkCircle,
  checkmarkCircleOutline,
  constructOutline,
  diamondOutline,
  flameOutline,
  footstepsOutline,
  home,
  homeOutline,
  locateOutline,
  person,
  personOutline,
  refreshOutline,
  ribbonOutline,
  sparklesOutline,
  starOutline,
  statsChart,
  statsChartOutline,
  trophyOutline,
  waterOutline,
} from 'ionicons/icons';

/**
 * Registers only the icons the app uses, so the bundle does not ship the
 * whole Ionicons set. Add an icon here before using it in a template.
 */
export function registerAppIcons(): void {
  addIcons({
    calendar,
    calendarOutline,
    checkmarkCircle,
    checkmarkCircleOutline,
    constructOutline,
    diamondOutline,
    flameOutline,
    footstepsOutline,
    home,
    homeOutline,
    locateOutline,
    person,
    personOutline,
    refreshOutline,
    ribbonOutline,
    sparklesOutline,
    starOutline,
    statsChart,
    statsChartOutline,
    trophyOutline,
    waterOutline,
  });
}
