import * as React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import fakeDataProvider from 'ra-data-fakerest';
import polyglotI18nProvider from 'ra-i18n-polyglot';
import {
    AdminContext,
    Notification,
    ResourceContextProvider,
    TestMemoryRouter,
    memoryStore,
} from 'react-admin';

import englishMessages from '../i18n/en';
import OrderList from './OrderList';

const order = (id: number, status: string) => ({
    id,
    reference: `REF${id}`,
    date: new Date(2026, 0, id).toISOString(),
    customer_id: 1,
    customer: { id: 1, first_name: 'Jane', last_name: 'Doe' },
    basket: [],
    total: 10,
    status,
    returned: false,
});

const setup = () => {
    window.matchMedia = ((query: string) => ({
        matches: false,
        media: query,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
    })) as any;
    const baseDataProvider = fakeDataProvider({
        orders: [
            order(1, 'ordered'),
            order(2, 'delivered'),
            order(3, 'delivered'),
            order(4, 'delivered'),
        ],
        customers: [{ id: 1, first_name: 'Jane', last_name: 'Doe' }],
    });
    const dataProvider = {
        ...baseDataProvider,
        // ra-data-fakerest doesn't support the embed syntax used by the demo
        getList: (resource: string, { meta, ...params }: any) =>
            baseDataProvider.getList(resource, params),
    };
    const updateMany = jest.spyOn(dataProvider, 'updateMany');
    render(
        <TestMemoryRouter initialEntries={['/orders']}>
            <AdminContext
                dataProvider={dataProvider}
                i18nProvider={polyglotI18nProvider(() => englishMessages, 'en')}
                store={memoryStore()}
            >
                <ResourceContextProvider value="orders">
                    <OrderList />
                </ResourceContextProvider>
                <Notification />
            </AdminContext>
        </TestMemoryRouter>
    );
    return { updateMany };
};

const openTab = async (name: string, reference: string) => {
    fireEvent.click(await screen.findByRole('tab', { name: RegExp(name) }));
    await screen.findByText(reference);
};

const selectOrder = (reference: string) => {
    const row = screen.getByText(reference).closest('tr')!;
    fireEvent.click(row.querySelector('input[type="checkbox"]')!);
};

const isReturned = (reference: string) =>
    screen
        .getByText(reference)
        .closest('tr')!
        .querySelector('[data-testid="true"]') != null;

describe('OrderList', () => {
    it('should mark the selected delivered orders as returned', async () => {
        const { updateMany } = setup();
        await openTab('delivered', 'REF2');
        selectOrder('REF2');
        selectOrder('REF3');
        fireEvent.click(await screen.findByText('Mark as returned'));

        await screen.findByText('2 orders marked as returned');
        expect(isReturned('REF2')).toBe(true);
        expect(isReturned('REF3')).toBe(true);
        expect(isReturned('REF4')).toBe(false);

        fireEvent.click(document.body);
        await waitFor(() => expect(updateMany).toHaveBeenCalledTimes(1));
        expect(updateMany.mock.calls[0][1]).toMatchObject({
            ids: [2, 3],
            data: { returned: true },
        });
    });

    it('should restore the orders on undo', async () => {
        const { updateMany } = setup();
        await openTab('delivered', 'REF2');
        selectOrder('REF2');
        selectOrder('REF3');
        fireEvent.click(await screen.findByText('Mark as returned'));
        fireEvent.click(await screen.findByText('Undo'));

        await waitFor(() => expect(isReturned('REF2')).toBe(false));
        expect(isReturned('REF3')).toBe(false);
        expect(updateMany).not.toHaveBeenCalled();
    });

    it('should not apply to orders selected in another tab', async () => {
        const { updateMany } = setup();
        await screen.findByText('REF1');
        selectOrder('REF1');
        await screen.findByText('1 item selected');
        expect(screen.queryByText('Mark as returned')).toBeNull();

        await openTab('delivered', 'REF2');
        selectOrder('REF2');
        fireEvent.click(await screen.findByText('Mark as returned'));
        await screen.findByText('Order marked as returned');
        fireEvent.click(document.body);

        await waitFor(() => expect(updateMany).toHaveBeenCalledTimes(1));
        expect(updateMany.mock.calls[0][1].ids).toEqual([2]);
    });
});
