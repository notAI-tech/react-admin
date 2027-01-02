import * as React from 'react';
import AssignmentReturn from '@mui/icons-material/AssignmentReturn';
import { BulkUpdateWithUndoButton } from 'react-admin';

const data = { returned: true };

const BulkMarkAsReturnedButton = () => (
    <BulkUpdateWithUndoButton
        label="resources.orders.action.mark_as_returned"
        icon={<AssignmentReturn />}
        data={data}
        successMessage="resources.orders.notifications.marked_as_returned"
    />
);

export default BulkMarkAsReturnedButton;
