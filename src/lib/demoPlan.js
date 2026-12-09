import { addDaysIso, todayIso } from '../utils/format.js';
import { validatePlan } from './validator.js';

/**
 * Build a bundled fallback Demo Mode result when /api/agent is unavailable.
 * Clearly tagged with isDemo: true so it is never presented as a live run.
 *
 * @param {import('../../server/schema.js').EventRequest} [userRequest]
 */
export function buildDemoResult(userRequest) {
  const isoPattern = /^\d{4}-\d{2}-\d{2}$/;
  const today = isoPattern.test(String(userRequest?.today || ''))
    ? userRequest.today
    : todayIso();
  const eventDate =
    isoPattern.test(String(userRequest?.date || '')) && userRequest.date >= today
      ? userRequest.date
      : addDaysIso(today, 14);
  const prepDate1 = addDaysIso(today, 2) <= eventDate ? addDaysIso(today, 2) : today;
  const prepDate2 = addDaysIso(today, 5) <= eventDate ? addDaysIso(today, 5) : eventDate;
  const budget = Number(userRequest?.budget) > 0 ? Number(userRequest.budget) : 120000;
  const rawGuests = Number(userRequest?.guests);
  const guests = rawGuests >= 1 && rawGuests <= 100_000 ? Math.round(rawGuests) : 100;
  const location = userRequest?.location || 'Bengaluru';

  const request = {
    event_type: userRequest?.event_type || 'Community Tech Meetup (Demo Sample)',
    today,
    date: eventDate,
    budget,
    guests,
    location,
    duration_hours: Number(userRequest?.duration_hours) || 4,
    preferences:
      userRequest?.preferences ||
      'Sample bundled plan shown in Demo Mode because the live API failed.',
  };

  const scale = Math.min(1, budget / 120000);
  const venueCost = Math.round(40000 * scale);
  const avCost = Math.round(15000 * scale);
  const foodUnit = Math.max(50, Math.round((35000 * scale) / guests));
  const foodTotal = guests * foodUnit;
  const opsCost = Math.round(8000 * scale);
  const contingency = Math.max(
    Math.ceil(budget * 0.05),
    Math.round(budget - (venueCost + avCost + foodTotal + opsCost))
  );
  const totalAllocated = venueCost + avCost + foodTotal + opsCost + contingency;
  const isTight = budget < 90000;

  const blueprint = {
    feasibility: {
      verdict: budget < 20000 ? 'infeasible' : isTight ? 'tight' : 'feasible',
      min_budget_estimate: Math.max(95000, guests * 950),
      reason:
        budget < 20000
          ? `A budget of ₹${budget} for ${guests} guests in ${location} cannot cover standard venue, AV, and catering costs.`
          : `Sample estimate for ${guests} guests in ${location} assuming community-tier venue and vegetarian high-tea.`,
      scope_note:
        budget < 90000
          ? 'Use a partner/community space to waive venue rental and limit refreshments to chai/snacks.'
          : '',
    },
    phases: [
      {
        name: 'Preparation',
        activities: [
          { id: 'A1', name: 'Venue & AV Confirmation', duration_minutes: 120, depends_on: [], owner_role: 'Venue Lead', priority: 'high' },
          { id: 'A2', name: 'Catering & Permits Finalization', duration_minutes: 90, depends_on: ['A1'], owner_role: 'Ops Lead', priority: 'high' },
        ],
      },
      {
        name: 'Event Day',
        activities: [
          { id: 'A3', name: 'Venue Setup & AV Soundcheck', duration_minutes: 90, depends_on: ['A1'], owner_role: 'AV Lead', priority: 'high' },
          { id: 'A4', name: 'Guest Check-in & Registration', duration_minutes: 60, depends_on: ['A3'], owner_role: 'Registration Lead', priority: 'medium' },
          { id: 'A5', name: 'Main Program & Lightning Talks', duration_minutes: 150, depends_on: ['A3'], owner_role: 'Program Host', priority: 'high' },
          { id: 'A6', name: 'High-Tea & Networking', duration_minutes: 60, depends_on: ['A5'], owner_role: 'Catering Lead', priority: 'medium' },
        ],
      },
      {
        name: 'Wrap-up',
        activities: [
          { id: 'A7', name: 'Teardown & Venue Handover', duration_minutes: 60, depends_on: ['A6'], owner_role: 'Ops Lead', priority: 'high' },
        ],
      },
    ],
    budget_targets: [
      { category: 'Venue', percent: 35 },
      { category: 'Food & Beverage', percent: 30 },
      { category: 'AV & Power', percent: 15 },
      { category: 'Operations & Safety', percent: 10 },
      { category: 'Contingency', percent: 10 },
    ],
    risks: [
      'Projector or wireless microphone dropouts during keynote transitions.',
      'Late attendee arrivals delaying the opening session.',
      'Power fluctuation requiring backup UPS/DG handover.',
    ],
  };

  const plan = {
    summary: `Demo Mode sample execution plan for ${request.event_type} in ${location} for ${guests} guests.`,
    schedule: [
      { id: 'S1', activity_id: 'A1', title: 'Venue & AV Vendor Confirmation', date: prepDate1, start: '08:30', end: '10:00', track: 'main', owner_role: 'Venue Lead', depends_on: [], notes: 'Verify capacity and backup power' },
      { id: 'S2', activity_id: 'A2', title: 'Catering, Fire Safety & Permissions', date: prepDate2, start: '10:00', end: '11:30', track: 'main', owner_role: 'Ops Lead', depends_on: ['S1'], notes: 'Lock final headcount and veg menu' },
      { id: 'S3', activity_id: 'A3', title: 'Stage Setup, AV Soundcheck & First-Aid Check', date: eventDate, start: '14:00', end: '15:30', track: 'main', owner_role: 'AV Lead', depends_on: ['S1'], notes: 'Test HDMI, 2 wireless mics, UPS' },
      { id: 'S4', activity_id: 'A4', title: 'Guest Check-in & Badge Desk', date: eventDate, start: '15:30', end: '16:30', track: 'support', owner_role: 'Registration Lead', depends_on: ['S3'], notes: 'QR check-in at main foyer' },
      { id: 'S5', activity_id: 'A5', title: 'Opening Remarks & Lightning Talks', date: eventDate, start: '15:30', end: '18:00', track: 'main', owner_role: 'Program Host', depends_on: ['S3'], notes: '4 talks + Q&A' },
      { id: 'S6', activity_id: 'A6', title: 'High-Tea & Networking', date: eventDate, start: '18:00', end: '19:00', track: 'main', owner_role: 'Catering Lead', depends_on: ['S5'], notes: 'Buffet layout near exit' },
      { id: 'S7', activity_id: 'A7', title: 'Cleanup, AV Pack-up & Venue Handover', date: eventDate, start: '19:00', end: '20:00', track: 'main', owner_role: 'Ops Lead', depends_on: ['S6'], notes: 'Clear waste and collect security deposit' },
    ],
    budget: {
      items: [
        { id: 'B1', category: 'Venue', item: 'Auditorium / Hall Rental', quantity: 1, unit_cost: venueCost, total: venueCost, is_estimate: true },
        { id: 'B2', category: 'AV & Power', item: 'Projector, PA Sound & Backup UPS', quantity: 1, unit_cost: avCost, total: avCost, is_estimate: true },
        { id: 'B3', category: 'Food & Beverage', item: 'Vegetarian High-Tea & Chai', quantity: guests, unit_cost: foodUnit, total: foodTotal, is_estimate: true },
        { id: 'B4', category: 'Operations & Safety', item: 'First-Aid Kit, Badges & Signage', quantity: 1, unit_cost: opsCost, total: opsCost, is_estimate: true },
        { id: 'B5', category: 'Contingency', item: 'Contingency Reserve (>=5%)', quantity: 1, unit_cost: contingency, total: contingency, is_estimate: true },
      ],
      total_allocated: totalAllocated,
      contingency,
    },
    checklist: [
      { id: 'C1', task: 'Sign venue contract and confirm backup power generator', category: 'Venue', owner_role: 'Venue Lead', due_date: prepDate1, priority: 'high', linked_activity_id: 'S1' },
      { id: 'C2', task: 'Confirm catering count and building entry permissions', category: 'Permissions & Catering', owner_role: 'Ops Lead', due_date: prepDate2, priority: 'high', linked_activity_id: 'S2' },
      { id: 'C3', task: 'Run full AV slide + wireless mic soundcheck and place first-aid kit', category: 'AV & Safety', owner_role: 'AV Lead', due_date: eventDate, priority: 'high', linked_activity_id: 'S3' },
      { id: 'C4', task: 'Prepare attendee check-in list and lanyards', category: 'Registration', owner_role: 'Registration Lead', due_date: prepDate2, priority: 'medium', linked_activity_id: 'S4' },
      { id: 'C5', task: 'Collect speaker decks and confirm timer cues', category: 'Program', owner_role: 'Program Host', due_date: prepDate2, priority: 'high', linked_activity_id: 'S5' },
      { id: 'C6', task: 'Inspect hot beverage dispensers and waste bins', category: 'Catering', owner_role: 'Catering Lead', due_date: eventDate, priority: 'medium', linked_activity_id: 'S6' },
      { id: 'C7', task: 'Complete post-event cleanup sweep and vendor sign-off', category: 'Wrap-up', owner_role: 'Ops Lead', due_date: eventDate, priority: 'high', linked_activity_id: 'S7' },
    ],
    assumptions: [
      'Bundled Demo Mode plan generated offline after live API fallback.',
      'Vegetarian high-tea pricing estimated for urban Indian community venue.',
    ],
    changes_made: [
      'Moved Guest Check-in (S4) to support track to eliminate main-track overlap with S5.',
      'Increased Contingency reserve (B5) to satisfy >=5% requirement and added first-aid check.',
    ],
  };

  const validation = validatePlan(plan, request);

  const history = [
    {
      round: 0,
      score: 70,
      passed: false,
      validator_findings: [
        {
          id: 'VF-1',
          type: 'main_track_overlap',
          severity: 'high',
          location: 'S5',
          evidence: `Main-track items S4 (15:30-16:30) and S5 (15:30-18:00) overlapped on ${eventDate}.`,
        },
        {
          id: 'VF-2',
          type: 'contingency_too_low',
          severity: 'medium',
          location: 'budget.contingency',
          evidence: 'Contingency was below 5% of total budget.',
        },
      ],
      audit_status: 'needs_revision',
      audit_issues: [
        {
          id: 'I1',
          type: 'main_track_overlap',
          severity: 'high',
          location: 'S5',
          evidence: 'Registration desk S4 and Lightning Talks S5 both occupied track "main" starting 15:30.',
          correction: 'Move S4 to track "support" with Registration Lead.',
        },
        {
          id: 'I2',
          type: 'safety_and_contingency',
          severity: 'medium',
          location: 'B5',
          evidence: 'Contingency reserve was under 5% and first-aid kit was missing from setup.',
          correction: 'Raise Contingency to >=5% and include first-aid readiness in S3/B4.',
        },
      ],
      changes_made: [],
    },
    {
      round: 1,
      score: validation.score,
      passed: validation.passed,
      validator_findings: validation.findings,
      audit_status: validation.passed ? 'approved' : 'needs_revision',
      audit_issues: validation.passed
        ? []
        : validation.findings.map((f, i) => ({
            id: `I-${i + 1}`,
            type: f.type,
            severity: f.severity,
            location: f.location,
            evidence: f.evidence,
            correction: 'Adjust plan to fit constrained budget.',
          })),
      changes_made: plan.changes_made,
    },
  ];

  const audit = {
    status: validation.passed ? 'approved' : 'needs_revision',
    issues: history[1].audit_issues,
    correction_instructions: validation.passed ? [] : ['Increase budget or further trim scope.'],
    strengths: [
      'Non-overlapping main track with parallel support check-in.',
      'Includes power backup, AV check, first-aid, and cleanup.',
    ],
  };

  const remaining_warnings = [
    ...validation.findings.map((f) => ({
      source: 'validator',
      severity: f.severity,
      location: f.location,
      message: f.evidence,
    })),
    ...audit.issues.map((issue) => ({
      source: 'advocate',
      severity: issue.severity,
      location: issue.location,
      message: issue.evidence,
      correction: issue.correction,
    })),
  ];

  return {
    isDemo: true,
    status: validation.passed && audit.status === 'approved' ? 'verified' : 'unresolved',
    request,
    blueprint,
    plan,
    validation,
    audit,
    history,
    remaining_warnings,
    rounds: 1,
  };
}
