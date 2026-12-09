/**
 * @typedef {Object} EventRequest
 * @property {string} event_type
 * @property {string} date - Event date in YYYY-MM-DD format
 * @property {string} today - Current date in YYYY-MM-DD format
 * @property {number} budget - Total budget in INR
 * @property {number} guests - Expected guest count
 * @property {string} [location]
 * @property {number} [duration_hours]
 * @property {string} [preferences]
 */

/**
 * @typedef {Object} BlueprintFeasibility
 * @property {"feasible" | "tight" | "infeasible"} verdict
 * @property {number} min_budget_estimate
 * @property {string} reason
 * @property {string} [scope_note]
 */

/**
 * @typedef {Object} BlueprintActivity
 * @property {string} id - Stable activity ID (e.g. "A1", "A2")
 * @property {string} name
 * @property {number} duration_minutes
 * @property {string[]} depends_on
 * @property {string} owner_role
 * @property {"high" | "medium" | "low"} priority
 */

/**
 * @typedef {Object} BlueprintPhase
 * @property {string} name
 * @property {BlueprintActivity[]} activities
 */

/**
 * @typedef {Object} BudgetTarget
 * @property {string} category
 * @property {number} percent
 */

/**
 * @typedef {Object} Blueprint
 * @property {BlueprintFeasibility} feasibility
 * @property {BlueprintPhase[]} phases
 * @property {BudgetTarget[]} budget_targets
 * @property {string[]} risks
 */

/**
 * @typedef {Object} ScheduleItem
 * @property {string} id
 * @property {string} activity_id
 * @property {string} title
 * @property {string} date - YYYY-MM-DD
 * @property {string} start - 24h HH:MM
 * @property {string} end - 24h HH:MM
 * @property {"main" | "support"} track
 * @property {string} owner_role
 * @property {string[]} depends_on
 * @property {string} [notes]
 */

/**
 * @typedef {Object} BudgetItem
 * @property {string} id
 * @property {string} category
 * @property {string} item
 * @property {number} quantity
 * @property {number} unit_cost
 * @property {number} total
 * @property {boolean} is_estimate
 */

/**
 * @typedef {Object} PlanBudget
 * @property {BudgetItem[]} items
 * @property {number} total_allocated
 * @property {number} contingency
 */

/**
 * @typedef {Object} ChecklistItem
 * @property {string} id
 * @property {string} task
 * @property {string} category
 * @property {string} owner_role
 * @property {string} due_date - YYYY-MM-DD
 * @property {"high" | "medium" | "low"} priority
 * @property {string} linked_activity_id
 */

/**
 * @typedef {Object} Plan
 * @property {string} summary
 * @property {ScheduleItem[]} schedule
 * @property {PlanBudget} budget
 * @property {ChecklistItem[]} checklist
 * @property {string[]} assumptions
 * @property {string[]} changes_made
 */

/**
 * @typedef {Object} AuditIssue
 * @property {string} id
 * @property {string} type
 * @property {"critical" | "high" | "medium" | "low"} severity
 * @property {string} evidence
 * @property {string} location
 * @property {string} correction
 */

/**
 * @typedef {Object} Audit
 * @property {"needs_revision" | "approved"} status
 * @property {AuditIssue[]} issues
 * @property {string[]} correction_instructions
 * @property {string[]} strengths
 */

export {};
