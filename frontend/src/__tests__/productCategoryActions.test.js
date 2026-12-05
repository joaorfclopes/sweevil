import Axios from 'axios';
import { deleteProductCategory } from '../actions/productCategoryActions';
import { PRODUCT_CATEGORY_DELETE_FAIL } from '../constants/productCategoryConstants';

vi.mock('axios');

it('includes the status and backend message when deleting a category fails', async () => {
  Axios.delete.mockRejectedValue({
    response: {
      status: 400,
      data: { message: 'Category is in use by one or more products' },
    },
    message: 'Request failed',
  });
  const dispatch = vi.fn();

  await deleteProductCategory('category-id')(dispatch);

  expect(dispatch).toHaveBeenCalledWith({
    type: PRODUCT_CATEGORY_DELETE_FAIL,
    payload: 'Category is in use by one or more products',
    statusCode: 400,
  });
});
