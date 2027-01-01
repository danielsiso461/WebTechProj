import { classes, useAppState } from '../shared.js';

export default function SchedulePDFExport() {
  const state = useAppState();
  const { t } = SWBOT.i18n;
  const cls = classes();
  return <>
    <button type="button" className={cls.btnGhost} aria-describedby="schedule-export-help" onClick={() => window.print()}>
      {t('schedule.exportButton')}
    </button>
    <p id="schedule-export-help" className={cls.muted}>{t('schedule.exportHelp')}</p>
  </>;
}
