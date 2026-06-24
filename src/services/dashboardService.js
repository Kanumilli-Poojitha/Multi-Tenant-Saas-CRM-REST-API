// src/services/dashboardService.js
const ContactRepository = require('../repositories/ContactRepository');
const DealRepository = require('../repositories/DealRepository');
const TaskRepository = require('../repositories/TaskRepository');

/**
 * All aggregation queries are executed through tenant-scoped repositories,
 * so every COUNT/SUM/GROUP BY is automatically filtered by
 * organization_id - there is no way to compute a metric across tenants.
 */
async function getDashboard(user) {
  const contactRepo = new ContactRepository(user.organizationId);
  const dealRepo = new DealRepository(user.organizationId);
  const taskRepo = new TaskRepository(user.organizationId);

  const [totalContacts, totalDealsValue, dealsByStage, pendingTasks] = await Promise.all([
    contactRepo.count(),
    dealRepo.sumValue(),
    dealRepo.countByStage(),
    taskRepo.countPending(),
  ]);

  return {
    total_contacts: totalContacts,
    total_deals_value: totalDealsValue,
    deals_by_stage: dealsByStage,
    pending_tasks: pendingTasks,
  };
}

module.exports = { getDashboard };