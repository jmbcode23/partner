import { registerWorkflows } from "@lovable.dev/workflows-sdk";

import { actionReminder } from "./action-reminder";

export default registerWorkflows({ workflows: [actionReminder] });
