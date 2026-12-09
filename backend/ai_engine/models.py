import torch
import torch.nn as nn
import numpy as np
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.tree import DecisionTreeRegressor
from sklearn.metrics import mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

class TrafficLSTM(nn.Module):
    def __init__(self, input_size, hidden_size, num_layers, output_size):
        super(TrafficLSTM, self).__init__()
        self.hidden_size = hidden_size
        self.num_layers = num_layers
        self.lstm = nn.LSTM(input_size, hidden_size, num_layers, batch_first=True)
        self.fc = nn.Linear(hidden_size, output_size)
        
    def forward(self, x):
        # x shape: (batch_size, seq_len, input_size)
        h0 = torch.zeros(self.num_layers, x.size(0), self.hidden_size).to(x.device)
        c0 = torch.zeros(self.num_layers, x.size(0), self.hidden_size).to(x.device)
        
        out, _ = self.lstm(x, (h0, c0))
        # Take the output of the last time step
        out = self.fc(out[:, -1, :])
        return out

class ModelManager:
    def __init__(self):
        self.scaler = StandardScaler()
        self.models = {
            "linear_regression": LinearRegression(),
            "decision_tree": DecisionTreeRegressor(random_state=42),
            "random_forest": RandomForestRegressor(n_estimators=50, random_state=42),
            "lstm": None # Initialized during training
        }
        self.metrics = {}
        
    def prepare_data(self, df):
        features = ["hour", "day", "is_weekend", "weather", "volume", "incident"]
        X = df[features].values
        y = df["congestion"].values
        
        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
        
        self.scaler.fit(X_train)
        X_train_scaled = self.scaler.transform(X_train)
        X_test_scaled = self.scaler.transform(X_test)
        
        return X_train_scaled, X_test_scaled, y_train, y_test
        
    def train_sklearn_models(self, X_train, y_train, X_test, y_test):
        for name in ["linear_regression", "decision_tree", "random_forest"]:
            model = self.models[name]
            model.fit(X_train, y_train)
            preds = model.predict(X_test)
            mse = mean_squared_error(y_test, preds)
            r2 = r2_score(y_test, preds)
            accuracy = max(0, min(100, r2 * 100)) # Pseudo-accuracy for display
            self.metrics[name] = {"mse": round(mse, 2), "accuracy": round(accuracy, 1)}
            
    def train_lstm(self, X_train, y_train, X_test, y_test, epochs=10):
        # For LSTM, we need sequences. Since this is synthetic tabular data, 
        # we'll adapt it into a sequence length of 1 for simplicity, 
        # just to satisfy the PyTorch integration requirement without complex sequence generation.
        X_tr_t = torch.tensor(X_train, dtype=torch.float32).unsqueeze(1) # shape: (batch, seq=1, features)
        y_tr_t = torch.tensor(y_train, dtype=torch.float32).unsqueeze(1)
        X_te_t = torch.tensor(X_test, dtype=torch.float32).unsqueeze(1)
        y_te_t = torch.tensor(y_test, dtype=torch.float32).unsqueeze(1)
        
        model = TrafficLSTM(input_size=6, hidden_size=32, num_layers=1, output_size=1)
        criterion = nn.MSELoss()
        optimizer = torch.optim.Adam(model.parameters(), lr=0.05)
        
        for epoch in range(epochs):
            model.train()
            optimizer.zero_grad()
            outputs = model(X_tr_t)
            loss = criterion(outputs, y_tr_t)
            loss.backward()
            optimizer.step()
            
        model.eval()
        with torch.no_grad():
            preds = model(X_te_t).squeeze().numpy()
            mse = mean_squared_error(y_test, preds)
            r2 = r2_score(y_test, preds)
            accuracy = max(0, min(100, r2 * 100))
            
        self.models["lstm"] = model
        self.metrics["lstm"] = {"mse": round(mse, 2), "accuracy": round(accuracy, 1)}
        
    def predict(self, model_name, features_dict):
        """
        features_dict: dict with keys "hour", "day", "is_weekend", "weather", "volume", "incident"
        """
        arr = np.array([[
            features_dict["hour"],
            features_dict["day"],
            features_dict["is_weekend"],
            features_dict["weather"],
            features_dict["volume"],
            features_dict["incident"]
        ]])
        
        arr_scaled = self.scaler.transform(arr)
        
        if model_name == "lstm":
            self.models["lstm"].eval()
            with torch.no_grad():
                x_t = torch.tensor(arr_scaled, dtype=torch.float32).unsqueeze(1)
                pred = self.models["lstm"](x_t).item()
        else:
            pred = self.models[model_name].predict(arr_scaled)[0]
            
        return max(5, min(98, pred))
