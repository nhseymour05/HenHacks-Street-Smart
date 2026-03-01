from sqlalchemy import Boolean, Column, Integer, String, Float, DateTime
from database import Base
import datetime

class EmergencyRoute(Base):
    __tablename__ = "active_routes"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_id = Column(String, index=True)
    
    # Simple route storage: start/end points + polyline string (mocked or real)
    start_lat = Column(Float)
    start_lng = Column(Float)
    end_lat = Column(Float)
    end_lng = Column(Float)
    
    # Store route as a JSON string or simplified polyline string
    route_polyline = Column(String, default="") 
    
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    expires_at = Column(DateTime)
