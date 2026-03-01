import axios from 'axios';

const API_URL = 'http://localhost:8000';

export const api = axios.create({
  baseURL: API_URL,
});

export const submitRoute = async (routeData) => {
  const response = await api.post('/routes/', routeData);
  return response.data;
};

export const getRoutes = async () => {
    const response = await api.get('/routes/');
    return response.data;
};
