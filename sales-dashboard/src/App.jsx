import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Activity, Server, Zap, Play, Square, Database } from 'lucide-react';

const API_QUERY = 'http://localhost:4000/graphql';
const API_INGEST = 'http://localhost:8001';
const API_FORECAST = 'http://localhost:8000/forecast';

const StatusBadge = ({ name, status }) => (
    <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium ${status ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
        <div className={`w-2 h-2 rounded-full ${status ? 'bg-green-500' : 'bg-red-500'}`} />
        {name}
    </div>
);

export default function Dashboard() {
    const [activeTab, setActiveTab] = useState('dashboard');
    const [salesData, setSalesData] = useState([]);
    const [forecastData, setForecastData] = useState([]);
    const [events, setEvents] = useState([]);
    const [logs, setLogs] = useState([]);
    const [totalRevenue, setTotalRevenue] = useState(0);
    const [health, setHealth] = useState({ query: false, ingest: false, forecast: false });
    const [ingestRunning, setIngestRunning] = useState(false);

    // Poll Data
    useEffect(() => {
        const fetchData = async () => {
            try {
                const queryRes = await axios.post(API_QUERY, {
                    query: "{ getTopSales(merchantId: \"123\") { totalRevenue categories { name amount } } }"
                });
                if (queryRes.data.data) {
                    const { totalRevenue, categories } = queryRes.data.data.getTopSales;
                    setTotalRevenue(totalRevenue);
                    setSalesData(categories);
                    setHealth(h => ({ ...h, query: true }));
                }
            } catch (e) { setHealth(h => ({ ...h, query: false })); }

            try {
                // Ingest Health & Events
                const ingestRes = await axios.get(`${API_INGEST}/health`);
                setHealth(h => ({ ...h, ingest: true }));
                setIngestRunning(ingestRes.data.ingestion_running);

                // Fetch Recent Events
                const eventsRes = await axios.get(`${API_INGEST}/events/recent`);
                setEvents(eventsRes.data);
            } catch (e) { setHealth(h => ({ ...h, ingest: false })); }
        };

        const interval = setInterval(fetchData, 2000);
        return () => clearInterval(interval);
    }, []);

    // Poll Logs only when tab is active
    useEffect(() => {
        if (activeTab !== 'logs') return;

        const fetchLogs = async () => {
            try {
                const res = await axios.get(`${API_INGEST}/logs/ingestion-service`);
                if (res.data.logs) setLogs(res.data.logs);
            } catch (e) { console.error("Failed to fetch logs", e); }
        };

        fetchLogs();
        const interval = setInterval(fetchLogs, 3000);
        return () => clearInterval(interval);
    }, [activeTab]);

    const handleBurst = async () => {
        await axios.post(`${API_INGEST}/ingest/burst`, { count: 100 });
    };

    const handleForecast = async () => {
        try {
            const res = await axios.post(API_FORECAST, { merchant_id: "123", horizon_days: 7 });
            setForecastData(res.data.predictions);
            setHealth(h => ({ ...h, forecast: true }));
        } catch (e) { setHealth(h => ({ ...h, forecast: false })); }
    };

    const toggleIngest = async () => {
        const endpoint = ingestRunning ? 'stop' : 'start';
        await axios.post(`${API_INGEST}/ingest/${endpoint}`);
        setIngestRunning(!ingestRunning);
    };

    return (
        <div className="min-h-screen p-8">
            <header className="mb-8">
                <div className="flex justify-between items-center mb-6">
                    <div>
                        <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">Commerce Control Plane</h1>
                        <p className="text-gray-500 mt-1">Real-time Sales Monitoring & Forecasting</p>
                    </div>
                    <div className="flex gap-2">
                        <StatusBadge name="Query Svc" status={health.query} />
                        <StatusBadge name="Ingest Svc" status={health.ingest} />
                        <StatusBadge name="Forecast AI" status={health.forecast} />
                    </div>
                </div>

                {/* Tab Navigation */}
                <div className="flex gap-4 border-b border-gray-200">
                    <button
                        onClick={() => setActiveTab('dashboard')}
                        className={`pb-2 px-1 font-medium transition-colors ${activeTab === 'dashboard' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                        Dashboard
                    </button>
                    <button
                        onClick={() => setActiveTab('logs')}
                        className={`pb-2 px-1 font-medium transition-colors ${activeTab === 'logs' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                        Service Logs
                    </button>
                    <button
                        onClick={() => setActiveTab('instructions')}
                        className={`pb-2 px-1 font-medium transition-colors ${activeTab === 'instructions' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                        Instructions
                    </button>
                </div>
            </header>

            {activeTab === 'dashboard' && (
                <>
                    {/* Stats Row */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                            <div className="flex items-center gap-4">
                                <div className="p-3 bg-blue-50 rounded-lg text-blue-600"><Activity /></div>
                                <div>
                                    <p className="text-sm text-gray-500">Total Revenue</p>
                                    <h3 className="text-2xl font-bold">${totalRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</h3>
                                </div>
                            </div>
                        </div>

                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col justify-center gap-3">
                            <div className="flex justify-between items-center">
                                <span className="font-medium text-gray-700 flex items-center gap-2"><Server size={18} /> Ingestion Control</span>
                                <span className={`text-xs px-2 py-1 rounded ${ingestRunning ? 'bg-green-100 text-green-700' : 'bg-gray-100'}`}>
                                    {ingestRunning ? 'STREAMING' : 'IDLE'}
                                </span>
                            </div>
                            <div className="flex gap-2">
                                <button onClick={toggleIngest} className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${ingestRunning ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-green-50 text-green-600 hover:bg-green-100'}`}>
                                    {ingestRunning ? 'Stop Stream' : 'Start Stream'}
                                </button>
                                <button onClick={handleBurst} className="flex-1 py-2 bg-indigo-50 text-indigo-600 rounded-lg text-sm font-medium hover:bg-indigo-100 flex items-center justify-center gap-2">
                                    <Zap size={16} /> Burst 100
                                </button>
                            </div>
                        </div>

                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col justify-center">
                            <button onClick={handleForecast} className="w-full py-3 bg-gradient-to-r from-purple-500 to-indigo-600 text-white rounded-lg shadow-md hover:shadow-lg transition font-medium flex items-center justify-center gap-2">
                                <Database size={18} /> Generate AI Forecast
                            </button>
                        </div>
                    </div>

                    {/* Charts Row */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                            <h3 className="text-lg font-semibold mb-6">Real-time Top Sales</h3>
                            <div className="h-80">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={salesData} layout="vertical">
                                        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                                        <XAxis type="number" />
                                        <YAxis dataKey="name" type="category" width={100} />
                                        <Tooltip cursor={{ fill: 'transparent' }} />
                                        <Bar dataKey="amount" fill="#4f46e5" radius={[0, 4, 4, 0]} barSize={20} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                            <h3 className="text-lg font-semibold mb-6">AI Forecast (Next 7 Days)</h3>
                            {forecastData.length > 0 ? (
                                <div className="h-80">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={forecastData}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                            <XAxis dataKey="category_name" />
                                            <YAxis />
                                            <Tooltip />
                                            <Legend />
                                            <Bar dataKey="predicted_amount" name="Predicted Sales" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            ) : (
                                <div className="h-80 flex items-center justify-center text-gray-400 border-2 border-dashed rounded-lg">
                                    Click "Generate AI Forecast" to view predictions
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Live Events Log */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                            Live Event Stream
                        </h3>
                        <div className="overflow-x-auto">
                            <table className="min-w-full text-sm text-left text-gray-500">
                                <thead className="text-xs text-gray-700 uppercase bg-gray-50">
                                    <tr>
                                        <th className="px-6 py-3">Event ID</th>
                                        <th className="px-6 py-3">Time</th>
                                        <th className="px-6 py-3">Category</th>
                                        <th className="px-6 py-3 text-right">Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {events.map((event) => (
                                        <tr key={event.event_id} className="bg-white border-b hover:bg-gray-50">
                                            <td className="px-6 py-4 font-mono">{event.event_id}</td>
                                            <td className="px-6 py-4">{new Date(event.timestamp * 1000).toLocaleTimeString()}</td>
                                            <td className="px-6 py-4">{event.category_id}</td>
                                            <td className="px-6 py-4 text-right font-medium text-gray-900">${event.amount.toFixed(2)}</td>
                                        </tr>
                                    ))}
                                    {events.length === 0 && (
                                        <tr>
                                            <td colSpan="4" className="px-6 py-8 text-center text-gray-400">
                                                No events yet. Start the stream or click 'Burst' to generate data.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}

            {activeTab === 'logs' && (
                <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-100 max-w-4xl mx-auto">
                    <h2 className="text-2xl font-bold mb-6 text-gray-800">Ingestion Service Logs</h2>
                    <div className="bg-gray-900 text-gray-100 p-4 rounded-lg font-mono text-sm h-96 overflow-y-auto">
                        {logs.length > 0 ? (
                            logs.map((line, i) => <div key={i}>{line}</div>)
                        ) : (
                            <div className="text-gray-500 italic">No logs available or fetching...</div>
                        )}
                    </div>
                </div>
            )}

            {activeTab === 'instructions' && (
                <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-100 max-w-4xl mx-auto">
                    <h2 className="text-2xl font-bold mb-6 text-gray-800">System Instructions</h2>

                    <div className="space-y-8">
                        <section>
                            <h3 className="text-lg font-semibold text-blue-600 mb-2 flex items-center gap-2">
                                <span className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-sm">1</span>
                                System Health Check
                            </h3>
                            <p className="text-gray-600 ml-10 mb-2">
                                Before starting, verify that the status indicators in the top right are green.
                            </p>
                            <ul className="text-sm text-gray-500 ml-10 list-disc pl-4 space-y-1">
                                <li><strong>Query Svc</strong>: Handles GraphQL requests for dashboard data.</li>
                                <li><strong>Ingest Svc</strong>: Handles data generation and Kafka streaming.</li>
                                <li><strong>Forecast AI</strong>: Python service providing ML predictions.</li>
                            </ul>
                        </section>

                        <section>
                            <h3 className="text-lg font-semibold text-blue-600 mb-2 flex items-center gap-2">
                                <span className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-sm">2</span>
                                Generating Traffic
                            </h3>
                            <p className="text-gray-600 ml-10 mb-4">
                                Use the middle control card on the Dashboard to simulate user activity.
                            </p>
                            <div className="ml-10 grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                                    <strong>Start Stream</strong>
                                    <p className="text-sm text-gray-500 mt-1">Starts a background job that generates a steady stream of random sales events (approx 1 per second).</p>
                                </div>
                                <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                                    <strong>Burst 100</strong>
                                    <p className="text-sm text-gray-500 mt-1">Instantly generates 100 sales events. Good for testing stress and immediate chart updates.</p>
                                </div>
                            </div>
                        </section>

                        <section>
                            <h3 className="text-lg font-semibold text-blue-600 mb-2 flex items-center gap-2">
                                <span className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-sm">3</span>
                                Viewing Forecasts
                            </h3>
                            <p className="text-gray-600 ml-10">
                                Click the <strong>Generate AI Forecast</strong> button to call the Python ML service.
                                It calculates predictions for the next 7 days based on current trends and displays them in the purple chart.
                            </p>
                        </section>
                    </div>
                </div>
            )}
        </div>
    );
}
