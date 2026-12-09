-- Seed data for Smart Mobility Framework

-- Admin User: admin@smartmobility.io / admin123
-- Password hash generated using bcrypt for 'admin123'
INSERT INTO users (name, email, password_hash, role) VALUES 
('System Admin', 'admin@smartmobility.io', '$2b$12$R.uJInyG1/K2dJ4A.nNlOuW8QyY19v7n2v2n/t2B5xG6.Y8mI.o12', 'admin')
ON CONFLICT (email) DO NOTHING;

-- Initial Incidents
INSERT INTO incidents (type, severity, location, description, status, timestamp) VALUES
('Accident', 'high', 'Silk Board', '2-vehicle collision, right lane blocked', 'investigating', NOW() - INTERVAL '1 hour'),
('Road Work', 'medium', 'Hebbal ORR', 'Lane narrowing due to construction', 'open', NOW() - INTERVAL '3 hours'),
('Heavy Traffic', 'low', 'MG Road', 'Peak hour congestion clearing slowly', 'open', NOW() - INTERVAL '30 minutes'),
('Signal Fault', 'critical', 'Marathahalli', 'Traffic signal malfunctioning', 'investigating', NOW() - INTERVAL '15 minutes');
