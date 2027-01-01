import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCurriculumIndex,
  selectCurriculumRecords,
} from "../backend/curriculum-index.mjs";

const official = (record) => record.verified === true;
const row = (department, name, academicYear = "2026-2027") => ({
  department,
  name,
  credits: 4,
  semester: 1,
  elective: false,
  academicYear,
  prerequisites: null,
  corequisites: null,
  sourceUrl: "https://w3.braude.ac.il/catalog",
  retrievedAt: "2026-12-28",
  verified: true,
});
const scope = (department, courseCodes) => ({ department, courseCodes, academicYear: '2026-2027' });
const catalog = [
  {
    code: "12345",
    curricula: [
      row("softwareEngineering", "A"),
      row("mechanicalEngineering", "B"),
    ],
  },
  {
    code: "99999",
    curricula: [
      { ...row("softwareEngineering", "Unverified"), verified: false },
    ],
  },
];
const index = buildCurriculumIndex(catalog, official);
test("selects scoped verified records with provenance and unknown requirements", () => {
  assert.deepEqual(
    selectCurriculumRecords(index, scope("softwareEngineering", ["12345"])),
    [
      {
        code: "12345",
        name: "A",
        credits: 4,
        semester: 1,
        elective: false,
        academicYear: "2026-2027",
        prerequisites: null,
        corequisites: null,
        sourceUrl: "https://w3.braude.ac.il/catalog",
        retrievedAt: "2026-12-28",
      },
    ],
  );
});
test("fails closed for missing, unverified, or wrong-department records", () => {
  assert.deepEqual(
    selectCurriculumRecords(
      index,
      scope("softwareEngineering", ["12345", "99999"]),
    ),
    [],
  );
  assert.deepEqual(
    selectCurriculumRecords(index, scope("civilEngineering", ["12345"])),
    [],
  );
});
test("fails closed on ambiguous department or year", () => {
  assert.deepEqual(selectCurriculumRecords(index, scope(null, ["12345"])), []);
  const ambiguous = buildCurriculumIndex(
    [
      {
        code: "12345",
        curricula: [
          row("softwareEngineering", "A"),
          row("softwareEngineering", "Old", "2025-2026"),
        ],
      },
    ],
    official,
  );
  assert.deepEqual(
    selectCurriculumRecords(ambiguous, { department: "softwareEngineering", courseCodes: ["12345"] }),
    [],
  );
});
test("deduplicates requested codes", () => {
  assert.equal(
    selectCurriculumRecords(
      index,
      scope("softwareEngineering", ["12345", "12345"]),
    ).length,
    1,
  );
});
test("selects a specified year within a program", () => {
  const twoYears = buildCurriculumIndex(
    [
      {
        code: "12345",
        curricula: [
          row("softwareEngineering", "Current"),
          row("softwareEngineering", "Old", "2025-2026"),
        ],
      },
    ],
    official,
  );
  const request = {
    department: "softwareEngineering",
    academicYear: "2026-2027",
    courseCodes: ["12345"],
  };
  const result = selectCurriculumRecords(twoYears, request);
  assert.equal(result.length, 1);
  assert.equal(result[0].name, "Current");
  assert.deepEqual(
    selectCurriculumRecords(twoYears, {
      ...request,
      academicYear: "2024-2025",
    }),
    [],
  );
});

test('duplicate records within one year and missing scope fail closed', () => {
  const record = row('softwareEngineering', 'A');
  const duplicate = buildCurriculumIndex([{ code: '12345', curricula: [record, record] }], official);
  assert.deepEqual(selectCurriculumRecords(duplicate, scope(record.department, ['12345'])), []);
  assert.deepEqual(selectCurriculumRecords(index, { courseCodes: ['12345'] }), []);
});
