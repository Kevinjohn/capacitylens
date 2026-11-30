import { type SchemaRules } from '@adonisjs/lucid/types/schema_generator'

const weekdays = { tsType: "import('@capacitylens/shared/types/entities').Weekday[]" }

// A product instant is the canonical UTC ISO string, which its model reads and writes through
// `isoTimestampColumn`; Lucid's own date-time format drops milliseconds.
const timestamp = {
  tsType: "import('@capacitylens/shared/types/entities').ISOTimestamp",
  decorators: [{ name: '@column' }],
}
const productInstants = (...names: string[]) =>
  Object.fromEntries(names.map((name) => [name, timestamp]))

export default {
  types: {
    date: {
      tsType: "import('@capacitylens/shared/types/entities').ISODate",
      decorators: [{ name: '@column' }],
    },
  },
  columns: {
    working_days: weekdays,
    half_days: weekdays,
  },
  tables: {
    companies: {
      columns: {
        ...productInstants('created_at', 'updated_at'),
        scheduling_mode: {
          tsType: "import('@capacitylens/shared/types/entities').SchedulingMode",
        },
        week_starts_on: { tsType: '0 | 1' },
        capacity_overview_access: {
          tsType: "import('@capacitylens/shared/types/entities').CapacityOverviewAccess",
        },
        date_style: {
          tsType: "import('@capacitylens/shared/types/entities').DateStyle",
        },
      },
    },
    activities: {
      columns: {
        ...productInstants('archived_at', 'created_at', 'updated_at'),
        kind: { tsType: "import('@capacitylens/shared/types/entities').ActivityKind" },
      },
    },
    allocations: {
      columns: {
        ...productInstants('created_at', 'updated_at'),
        status: { tsType: "import('@capacitylens/shared/types/entities').AllocationStatus" },
      },
    },
    resources: {
      columns: {
        ...productInstants('archived_at', 'created_at', 'updated_at'),
        kind: { tsType: "import('@capacitylens/shared/types/entities').ResourceKind" },
        employment_type: {
          tsType: "import('@capacitylens/shared/types/entities').EmploymentType",
        },
        engagement: {
          tsType: "import('@capacitylens/shared/types/entities').ResourceEngagement",
        },
      },
    },
    time_off: {
      columns: {
        ...productInstants('created_at', 'updated_at'),
        type: { tsType: "import('@capacitylens/shared/types/entities').TimeOffType" },
      },
    },
    account_member_resources: { columns: productInstants('created_at', 'updated_at') },
    clients: { columns: productInstants('archived_at', 'created_at', 'updated_at') },
    closures: { columns: productInstants('created_at', 'updated_at') },
    deleted_batches: { columns: productInstants('consumed_at', 'created_at') },
    disciplines: { columns: productInstants('created_at', 'updated_at') },
    memberships: { columns: productInstants('created_at', 'updated_at') },
    phases: { columns: productInstants('created_at', 'updated_at') },
    planning_mutations: { columns: productInstants('created_at') },
    projects: { columns: productInstants('archived_at', 'created_at', 'updated_at') },
    // Account Kit's Lucid adapter reads and writes these as Luxon values.
    users: {
      columns: {
        created_at: {
          tsType: "import('@capacitylens/shared/types/entities').ISOTimestamp",
          decorators: [{ name: '@column' }],
        },
        updated_at: {
          tsType: "import('@capacitylens/shared/types/entities').ISOTimestamp",
          decorators: [{ name: '@column' }],
        },
        email_verified_at: {
          tsType: "import('luxon').DateTime | null",
          decorators: [{ name: '@column.dateTime' }],
        },
        credentials_changed_at: {
          tsType: "import('luxon').DateTime | null",
          decorators: [{ name: '@column.dateTime' }],
        },
      },
    },
    audit_entries: {
      columns: {
        ...productInstants('created_at', 'updated_at'),
        details: { tsType: 'unknown' },
      },
    },
    company_settings: {
      columns: {
        ...productInstants('created_at', 'updated_at'),
        value: { tsType: 'unknown' },
      },
    },
  },
} satisfies SchemaRules
