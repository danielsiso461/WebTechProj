// Index only source-verified curriculum records, retaining their original provenance.
export function buildCurriculumIndex(catalog, isOfficial) {
    const index = new Map();
    for (const course of catalog) {
        if (typeof course?.code !== 'string' || !Array.isArray(course.curricula)) continue;
        for (const record of course.curricula) {
            if (!isOfficial(record)) continue;
            // Keep records separated by program and source year under each course code.
            const byScope = index.get(course.code) ?? new Map();
            const scope = JSON.stringify([record.department ?? null, record.academicYear ?? null]);
            const entries = byScope.get(scope) ?? [];
            entries.push({ ...record, code: course.code });
            byScope.set(scope, entries);
            index.set(course.code, byScope);
        }
    }
    return index;
}

export function selectCurriculumRecords(index, { department, academicYear: requestedYear = null, courseCodes }) {
    if (!department || !requestedYear) return [];
    const selected = [];
    for (const code of new Set(courseCodes)) {
        const matches = index.get(code)?.get(JSON.stringify([department, requestedYear])) ?? [];
        // Reject the entire selection when any requested course is missing or ambiguous.
        if (matches.length !== 1) return [];
        const { name, credits, semester, elective, academicYear, prerequisites, corequisites, sourceUrl, retrievedAt } = matches[0];
        const evidence = matches[0].timetable;
        selected.push({ ...(evidence ? { timetable: evidence } : {}), code, name, credits, semester, elective, academicYear, prerequisites: evidence ? null : prerequisites, corequisites: evidence ? null : corequisites, sourceUrl, retrievedAt });
    }
    return selected;
}