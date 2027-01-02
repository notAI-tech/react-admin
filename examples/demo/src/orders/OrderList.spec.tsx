import * as React from 'react';
import { QueryClient } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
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

const setup = ({ perPage = 25 } = {}) => {
    window.matchMedia = ((query: string) => ({
        matches: false,
        media: query,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
    })) as any;
    let listDelay: Promise<void> | undefined;
    const baseDataProvider = fakeDataProvider({
        orders: [
            order(1, 'ordered'),
            order(2, 'delivered'),
            order(3, 'delivered'),
            order(4, 'delivered'),
            order(5, 'delivered'),
            order(6, 'delivered'),
            order(7, 'delivered'),
            order(8, 'cancelled'),
        ],
        customers: [{ id: 1, first_name: 'Jane', last_name: 'Doe' }],
    });
    const dataProvider = {
        ...baseDataProvider,
        // ra-data-fakerest doesn't support the embed syntax used by the demo
        getList: async (resource: string, { meta, ...params }: any) => {
            if (params.pagination.perPage === perPage) await listDelay;
            return baseDataProvider.getList(resource, params);
        },
    };
    const updateMany = jest.spyOn(dataProvider, 'updateMany');
    const store = memoryStore();
    const queryClient = new QueryClient();
    const ui = (children: React.ReactNode) => (
        <TestMemoryRouter
            initialEntries={[
                `/orders?filter=${encodeURIComponent('{"status":"ordered"}')}&sort=date&order=DESC&perPage=${perPage}&page=1`,
            ]}
        >
            <AdminContext
                dataProvider={dataProvider}
                i18nProvider={polyglotI18nProvider(() => englishMessages, 'en')}
                store={store}
                queryClient={queryClient}
            >
                <ResourceContextProvider value="orders">
                    {children}
                </ResourceContextProvider>
                <Notification />
            </AdminContext>
        </TestMemoryRouter>
    );
    const { rerender } = render(ui(<OrderList />));
    return {
        updateMany,
        // Same cache update as the one made by an undoable edit
        cancelOrder: (id: number) => {
            act(() => {
                queryClient.setQueriesData(
                    { queryKey: ['orders', 'getList'] },
                    (list: any) => ({
                        ...list,
                        data: list.data.map((record: any) =>
                            record.id === id
                                ? { ...record, status: 'cancelled' }
                                : record
                        ),
                    })
                );
            });
        },
        delayNextList: () => {
            let resolve = () => {};
            listDelay = new Promise(r => {
                resolve = r;
            });
            return () => resolve();
        },
        leaveAndReturn: async () => {
            rerender(ui(<p>Another page</p>));
            await screen.findByText('Another page');
            rerender(ui(<OrderList />));
        },
    };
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

    it('should ignore the rows of the previous tab while loading', async () => {
        const { updateMany, delayNextList } = setup();
        await screen.findByText('REF1');
        const resolveList = delayNextList();
        fireEvent.click(screen.getByRole('tab', { name: /delivered/ }));
        await screen.findByText('Returned');
        selectOrder('REF1');
        resolveList();

        await screen.findByText('REF2');
        selectOrder('REF2');
        fireEvent.click(await screen.findByText('Mark as returned'));
        await screen.findByText('Order marked as returned');
        fireEvent.click(document.body);

        await waitFor(() => expect(updateMany).toHaveBeenCalledTimes(1));
        expect(updateMany.mock.calls[0][1].ids).toEqual([2]);
    });

    it('should ignore the delivered rows while loading another tab', async () => {
        const { delayNextList } = setup();
        await openTab('delivered', 'REF2');
        const resolveList = delayNextList();
        fireEvent.click(screen.getByRole('tab', { name: /cancelled/ }));
        await waitFor(() => expect(screen.queryByText('Returned')).toBeNull());
        fireEvent.click(document.querySelector('thead input')!);
        resolveList();

        await screen.findByText('REF8');
        selectOrder('REF8');
        await screen.findByText('1 item selected');
    });

    it('should select a range when an order of another page is selected', async () => {
        const { updateMany } = setup({ perPage: 5 });
        await openTab('delivered', 'REF7');
        fireEvent.click(screen.getByLabelText('Go to next page'));
        await screen.findByText('REF2');
        selectOrder('REF2');
        fireEvent.click(screen.getByLabelText('Go to previous page'));
        await screen.findByText('REF6');
        selectOrder('REF6');
        fireEvent.click(
            screen
                .getByText('REF4')
                .closest('tr')!
                .querySelector('input[type="checkbox"]')!,
            { shiftKey: true }
        );
        await screen.findByText('4 items selected');
        fireEvent.click(await screen.findByText('Mark as returned'));
        await screen.findByText('4 orders marked as returned');
        fireEvent.click(document.body);

        await waitFor(() => expect(updateMany).toHaveBeenCalledTimes(1));
        expect([...updateMany.mock.calls[0][1].ids].sort()).toEqual([
            2, 4, 5, 6,
        ]);
    });

    it('should not keep the selection after leaving the list', async () => {
        const { leaveAndReturn } = setup();
        await openTab('delivered', 'REF2');
        selectOrder('REF2');
        await screen.findByText('1 item selected');

        await leaveAndReturn();
        await screen.findByText('REF2');
        expect(document.querySelectorAll('tbody input:checked')).toHaveLength(
            0
        );
        expect(
            document.querySelector('.RaBulkActionsToolbar-collapsed')
        ).not.toBeNull();
    });

    it('should not select an order that has just been cancelled', async () => {
        const { updateMany, cancelOrder } = setup();
        await openTab('delivered', 'REF2');
        cancelOrder(2);
        await waitFor(() =>
            expect(
                screen.getByText('REF2').closest('tr')!.querySelector('input')
            ).toHaveProperty('disabled', true)
        );
        fireEvent.click(document.querySelector('thead input')!);
        fireEvent.click(await screen.findByText('Mark as returned'));
        await screen.findByText('5 orders marked as returned');
        fireEvent.click(document.body);

        await waitFor(() => expect(updateMany).toHaveBeenCalledTimes(1));
        expect(updateMany.mock.calls[0][1].ids).not.toContain(2);
    });

    it('should select all the delivered orders', async () => {
        const { updateMany } = setup({ perPage: 5 });
        await openTab('delivered', 'REF7');
        fireEvent.click(document.querySelector('thead input')!);
        fireEvent.click(await screen.findByText('Select all'));
        await screen.findByText('6 items selected');
        fireEvent.click(await screen.findByText('Mark as returned'));
        await screen.findByText('6 orders marked as returned');
        fireEvent.click(document.body);

        await waitFor(() => expect(updateMany).toHaveBeenCalledTimes(1));
        expect([...updateMany.mock.calls[0][1].ids].sort()).toEqual([
            2, 3, 4, 5, 6, 7,
        ]);
    });
});
