FROM redis:7-alpine
CMD ["redis-server", "--bind", "* -::*", "--protected-mode", "no", "--maxmemory", "150mb", "--maxmemory-policy", "noeviction", "--save", "", "--appendonly", "no"]
