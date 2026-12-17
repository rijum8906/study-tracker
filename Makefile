SERVICE := StudyTrackerd
SYSTEMCTL ?= sudo systemctl
JOURNALCTL ?= sudo journalctl

.PHONY: help install uninstall build frontend backend start stop restart status enable disable logs

help:
	@echo "Targets:"
	@echo "  make install    Build and install the StudyTrackerd systemd service"
	@echo "  make uninstall  Remove the service and installed files (keeps data)"
	@echo "  make build      Build frontend and backend"
	@echo "  make start      Start the service"
	@echo "  make stop       Stop the service"
	@echo "  make restart    Restart the service"
	@echo "  make status     Show service status"
	@echo "  make enable     Enable the service at boot"
	@echo "  make disable    Disable the service at boot"
	@echo "  make logs       Follow service logs"

install:
	./scripts/install.sh install

uninstall:
	sudo ./scripts/install.sh uninstall

build: frontend backend

frontend:
	cd web && npm install --no-audit --no-fund && npm run build

backend:
	cd backend && cargo build --release

start:
	$(SYSTEMCTL) start $(SERVICE)

stop:
	$(SYSTEMCTL) stop $(SERVICE)

restart:
	$(SYSTEMCTL) restart $(SERVICE)

status:
	$(SYSTEMCTL) status $(SERVICE) --no-pager

enable:
	$(SYSTEMCTL) enable $(SERVICE)

disable:
	$(SYSTEMCTL) disable $(SERVICE)

logs:
	$(JOURNALCTL) -u $(SERVICE) -f
