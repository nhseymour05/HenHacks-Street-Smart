from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime

class RouteCommon(BaseModel):
    vehicle_id: str
    start_lat: float
    start_lng: float
    end_lat: float
    end_lng: float
    route_polyline: Optional[str] = None

class RouteCreate(RouteCommon):
    expires_in_minutes: int = 15

class Route(RouteCommon):
    id: int
    is_active: bool
    created_at: datetime
    expires_at: datetime

    class Config:
        orm_mode = True
