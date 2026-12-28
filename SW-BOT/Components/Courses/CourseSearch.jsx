import { useAppState, classes } from '../shared.js';

export default function CourseSearch({ value, filters, onQuery, onFilter }) {
  const state = useAppState();
  const { t, number } = SWBOT.i18n;
  const cls = classes();
  const programs = SWBOT.api.academicPrograms();
  const years = [...new Set(programs.map(({ academicYear }) => academicYear))].sort().reverse();
  const semesters = [...new Set(SWBOT.api.courses().flatMap(({ curricula }) =>
    curricula.map((item) => item.semester)).filter(Number.isFinite))].sort((a, b) => a - b);

  return (
    <div className="academic-catalog-filters">
      <label className="academic-filter-search">{t('courses.searchLabel')}
        <input type="search" dir="auto" value={value} placeholder={t('courses.searchPlaceholder')}
          className={cls.input} onChange={(event) => onQuery(event.target.value)} />
      </label>
      <label>{t('courses.filterDepartment')}<select className={cls.input} value={filters.department}
        onChange={(event) => onFilter('department', event.target.value)}>
        <option value="all">{t('courses.allDepartments')}</option>
        {SWBOT.user.Auth.departments.map((id) => <option key={id} value={id}>{t(`department.${id}`)}</option>)}
      </select></label>
      <label>{t('courses.curriculumYear')}<select className={cls.input} value={filters.year}
        onChange={(event) => onFilter('year', event.target.value)}>
        <option value="all">{t('courses.allCurriculumYears')}</option>
        {years.map((year) => <option key={year} value={year}>{year}</option>)}
      </select></label>
      <label>{t('courses.filterSemester')}<select className={cls.input} value={filters.semester}
        onChange={(event) => onFilter('semester', event.target.value)}>
        <option value="all">{t('courses.allSemesters')}</option>
        {semesters.map((semester) => <option key={semester} value={semester}>{t('academic.semester', { semester: number(semester) })}</option>)}
      </select></label>
      <label>{t('courses.filterType')}<select className={cls.input} value={filters.type}
        onChange={(event) => onFilter('type', event.target.value)}>
        <option value="all">{t('courses.allTypes')}</option>
        <option value="required">{t('courses.requiredOnly')}</option>
        <option value="elective">{t('courses.electiveOnly')}</option>
      </select></label>
    </div>
  );
}
